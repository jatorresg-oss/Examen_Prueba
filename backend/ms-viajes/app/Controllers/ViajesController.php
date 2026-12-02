<?php

namespace App\Controllers;

use App\Models\ProgramacionViaje;
use App\Models\SeguimientoViaje;
use Illuminate\Database\Capsule\Manager as Capsule;
use Illuminate\Database\Eloquent\Collection;
use InvalidArgumentException;

/**
 * Lógica de negocio de viajes (Días 11 y 12).
 *
 * `programaciones_viajes` la crea ms-rutas, pero está en la base compartida
 * `logitrans`: ms-viajes la consulta y actualiza directamente, sin comunicación
 * HTTP con ningún otro microservicio. Cada cambio operativo se registra además
 * en `seguimientos_viajes`.
 */
class ViajesController
{
    private const ESTADOS = ['programado', 'en_transito', 'retrasado', 'finalizado', 'cancelado'];

    /** Transiciones permitidas desde cada estado (el mismo estado se permite para novedades). */
    private const TRANSICIONES = [
        'programado' => ['en_transito', 'retrasado', 'cancelado'],
        'en_transito' => ['retrasado', 'finalizado', 'cancelado'],
        'retrasado' => ['en_transito', 'finalizado', 'cancelado'],
        'finalizado' => [],
        'cancelado' => [],
    ];

    private const MAX_NOVEDAD = 1000;

    /** Listado general o filtrado por conductor, vehículo, ruta, estado y fecha. */
    public function all(array $filters = []): Collection
    {
        $query = ProgramacionViaje::query();

        foreach (['conductor_id', 'vehiculo_id', 'ruta_id'] as $field) {
            $value = trim((string) ($filters[$field] ?? ''));
            if ($value !== '') {
                $query->where($field, (int) $value);
            }
        }

        $estado = trim((string) ($filters['estado'] ?? ''));
        if ($estado !== '') {
            $query->where('estado', $estado);
        }

        $fecha = trim((string) ($filters['fecha'] ?? ''));
        if ($fecha !== '') {
            $query->whereDate('fecha_salida', $fecha);
        }

        return $query->orderByDesc('fecha_salida')->orderBy('id')->get();
    }

    /** Obtiene el viaje programado o responde 404 si no existe. */
    public function find(int $id): ProgramacionViaje
    {
        $programacion = ProgramacionViaje::find($id);

        if (!$programacion) {
            throw new InvalidArgumentException('Programación no encontrada.', 404);
        }

        return $programacion;
    }

    /**
     * Inicia un viaje: `programado` (o `retrasado`) → `en_transito`.
     * Deja constancia en el seguimiento; el cuerpo admite una novedad opcional.
     */
    public function iniciar(int $id, array $data = []): array
    {
        $programacion = $this->find($id);

        if (!in_array($programacion->estado, ['programado', 'retrasado'], true)) {
            throw new InvalidArgumentException(
                'Solo se puede iniciar un viaje programado o retrasado.',
                409
            );
        }

        $novedad = $this->novedadOpcional($data, 'Viaje iniciado.');

        return Capsule::transaction(function () use ($programacion, $novedad) {
            $programacion->estado = 'en_transito';
            $programacion->save();

            return [
                'programacion' => $programacion->fresh() ?? $programacion,
                'seguimiento' => $this->registrar($programacion, 'en_transito', $novedad),
            ];
        });
    }

    /** Cambia el estado de la programación respetando las transiciones permitidas. */
    public function cambiarEstado(int $id, array $data): ProgramacionViaje
    {
        $programacion = $this->find($id);
        $estado = strtolower(trim((string) ($data['estado'] ?? '')));

        if ($estado === '') {
            throw new InvalidArgumentException('El estado es obligatorio.', 422);
        }

        if (!in_array($estado, self::ESTADOS, true)) {
            throw new InvalidArgumentException('Estado no válido.', 422);
        }

        $this->assertTransicion($programacion->estado, $estado);

        if ($estado === 'finalizado') {
            $this->assertIniciado($id);
        }

        if ($estado === $programacion->estado) {
            return $programacion;
        }

        $programacion->estado = $estado;
        $programacion->save();

        return $programacion->fresh() ?? $programacion;
    }

    /**
     * Registra una novedad (retraso, incidente, observación o cambio operativo).
     * Cada novedad inserta una fila en `seguimientos_viajes` y actualiza el
     * estado actual de la programación (el estado actual se conserva si no se envía).
     */
    public function registrarNovedad(int $id, array $data): array
    {
        $programacion = $this->find($id);

        if (in_array($programacion->estado, ['finalizado', 'cancelado'], true)) {
            throw new InvalidArgumentException(
                'El viaje ya está finalizado o cancelado; no se pueden registrar novedades.',
                409
            );
        }

        $novedad = trim((string) ($data['novedad'] ?? ''));
        if ($novedad === '') {
            throw new InvalidArgumentException('La novedad es obligatoria.', 422);
        }
        if (strlen($novedad) > self::MAX_NOVEDAD) {
            throw new InvalidArgumentException(
                'La novedad no puede superar los 1000 caracteres.',
                422
            );
        }

        $estado = array_key_exists('estado', $data)
            ? strtolower(trim((string) $data['estado']))
            : $programacion->estado;

        if ($estado === '') {
            $estado = $programacion->estado;
        }

        if (!in_array($estado, self::ESTADOS, true)) {
            throw new InvalidArgumentException('Estado no válido.', 422);
        }

        $this->assertTransicion($programacion->estado, $estado);

        if ($estado === 'finalizado') {
            $this->assertIniciado($id);
        }

        return Capsule::transaction(function () use ($programacion, $estado, $novedad) {
            $seguimiento = $this->registrar($programacion, $estado, $novedad);

            if ($estado !== $programacion->estado) {
                $programacion->estado = $estado;
                $programacion->save();
                $programacion = $programacion->fresh() ?? $programacion;
            }

            return ['seguimiento' => $seguimiento, 'programacion' => $programacion];
        });
    }

    /**
     * Finaliza un viaje iniciado (`en_transito` o `retrasado`) y registra la
     * novedad. Un viaje `programado`, `cancelado` o ya `finalizado` da 409.
     */
    public function finalizar(int $id, array $data = []): array
    {
        $programacion = $this->find($id);

        if (!in_array($programacion->estado, ['en_transito', 'retrasado'], true)) {
            throw new InvalidArgumentException(
                'Solo se puede finalizar un viaje que haya sido iniciado.',
                409
            );
        }

        $this->assertIniciado($id);
        $novedad = $this->novedadOpcional($data, 'Viaje finalizado.');

        return Capsule::transaction(function () use ($programacion, $novedad) {
            $programacion->estado = 'finalizado';
            $programacion->save();

            return [
                'programacion' => $programacion->fresh() ?? $programacion,
                'seguimiento' => $this->registrar($programacion, 'finalizado', $novedad),
            ];
        });
    }

    /** Valida la transición de estados y bloquea los estados terminales. */
    private function assertTransicion(string $actual, string $nuevo): void
    {
        if ($actual === $nuevo) {
            return;
        }

        if (!in_array($nuevo, self::TRANSICIONES[$actual] ?? [], true)) {
            throw new InvalidArgumentException(
                "No se puede cambiar el estado de {$actual} a {$nuevo}.",
                409
            );
        }
    }

    /** Confirma que el viaje fue iniciado (existe seguimiento `en_transito`). */
    private function assertIniciado(int $id): void
    {
        $iniciado = SeguimientoViaje::query()
            ->where('programacion_viaje_id', $id)
            ->where('estado', 'en_transito')
            ->exists();

        if (!$iniciado) {
            throw new InvalidArgumentException('El viaje todavía no ha sido iniciado.', 409);
        }
    }

    /** Novedad opcional para iniciar/finalizar; si viene vacía se usa la del sistema. */
    private function novedadOpcional(array $data, string $porDefecto): string
    {
        if (!array_key_exists('novedad', $data)) {
            return $porDefecto;
        }

        $novedad = trim((string) $data['novedad']);

        if ($novedad === '') {
            return $porDefecto;
        }

        if (strlen($novedad) > self::MAX_NOVEDAD) {
            throw new InvalidArgumentException(
                'La novedad no puede superar los 1000 caracteres.',
                422
            );
        }

        return $novedad;
    }

    /** Inserta una fila de seguimiento con la fecha y hora del servidor. */
    private function registrar(ProgramacionViaje $programacion, string $estado, string $novedad): SeguimientoViaje
    {
        return SeguimientoViaje::create([
            'programacion_viaje_id' => $programacion->id,
            'fecha' => date('Y-m-d'),
            'hora' => date('H:i:s'),
            'estado' => $estado,
            'novedad' => $novedad,
        ]);
    }
}

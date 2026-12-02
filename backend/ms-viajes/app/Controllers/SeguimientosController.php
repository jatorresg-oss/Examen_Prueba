<?php

namespace App\Controllers;

use App\Models\ProgramacionViaje;
use App\Models\SeguimientoViaje;
use Illuminate\Database\Eloquent\Collection;
use InvalidArgumentException;

/**
 * Consultas del historial de seguimiento (Día 13).
 *
 * Los seguimientos se escriben en ViajesController al iniciar, registrar
 * novedades y finalizar; aquí solo se consultan, tanto de forma general como
 * por programación de viaje.
 */
class SeguimientosController
{
    /** Listado general o filtrado por programación, estado y fecha. */
    public function all(array $filters = []): Collection
    {
        $query = SeguimientoViaje::query();

        $programacionId = trim((string) ($filters['programacion_viaje_id'] ?? ''));
        if ($programacionId !== '' && ctype_digit($programacionId)) {
            $query->where('programacion_viaje_id', (int) $programacionId);
        }

        $estado = trim((string) ($filters['estado'] ?? ''));
        if ($estado !== '') {
            $query->where('estado', $estado);
        }

        $fecha = trim((string) ($filters['fecha'] ?? ''));
        if ($fecha !== '') {
            $query->whereDate('fecha', $fecha);
        }

        return $query->orderBy('fecha')->orderBy('hora')->orderBy('id')->get();
    }

    /**
     * Historial completo de un viaje: la programación actual y todas sus filas
     * de seguimiento en orden cronológico. Devuelve 404 si no existe.
     */
    public function historial(int $id): array
    {
        $programacion = ProgramacionViaje::find($id);

        if (!$programacion) {
            throw new InvalidArgumentException('Programación no encontrada.', 404);
        }

        $seguimientos = SeguimientoViaje::query()
            ->where('programacion_viaje_id', $id)
            ->orderBy('fecha')
            ->orderBy('hora')
            ->orderBy('id')
            ->get();

        return [
            'programacion' => $programacion,
            'seguimientos' => $seguimientos,
        ];
    }
}

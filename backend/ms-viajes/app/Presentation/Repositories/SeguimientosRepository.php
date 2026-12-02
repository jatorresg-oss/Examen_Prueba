<?php

namespace App\Presentation\Repositories;

use App\Controllers\SeguimientosController;
use Illuminate\Database\QueryException;
use InvalidArgumentException;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Throwable;

/** Adaptadores HTTP de las consultas de seguimiento (Día 13). */
class SeguimientosRepository
{
    /** GET /seguimientos?programacion_viaje_id=&estado=&fecha= */
    public function all(Request $request, Response $response): Response
    {
        $filters = $request->getQueryParams();

        return $this->run($response, function () use ($filters) {
            return (new SeguimientosController())->all($filters);
        });
    }

    /** GET /viajes/{id}/historial — programación + cronología de novedades. */
    public function historial(Request $request, Response $response, array $args): Response
    {
        return $this->run($response, function () use ($args) {
            return (new SeguimientosController())->historial((int) ($args['id'] ?? 0));
        });
    }

    /** Ejecuta la acción y convierte las excepciones en respuestas JSON. */
    private function run(Response $response, callable $action): Response
    {
        try {
            return $this->json($response, $action());
        } catch (InvalidArgumentException $ex) {
            $status = $ex->getCode();
            $allowed = [400, 401, 403, 404, 409, 422];

            return $this->json(
                $response,
                ['message' => $ex->getMessage()],
                in_array($status, $allowed, true) ? $status : 400
            );
        } catch (QueryException $ex) {
            return $this->json(
                $response,
                ['message' => 'No se pudo conectar con MySQL. Verifica que el servidor esté iniciado en el puerto 3306 y que la base logitrans exista.'],
                500
            );
        } catch (Throwable $ex) {
            return $this->json(
                $response,
                ['message' => 'Ocurrió un error inesperado en el servicio de viajes.'],
                500
            );
        }
    }

    private function json(Response $response, $data, int $status = 200): Response
    {
        $payload = json_encode($data, JSON_UNESCAPED_UNICODE);
        $response->getBody()->write($payload === false ? '{}' : $payload);

        return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
    }
}

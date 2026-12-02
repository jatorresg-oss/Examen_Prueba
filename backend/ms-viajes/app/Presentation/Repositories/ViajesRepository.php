<?php

namespace App\Presentation\Repositories;

use App\Controllers\ViajesController;
use Illuminate\Database\QueryException;
use InvalidArgumentException;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Throwable;

/** Adaptadores HTTP de viajes: lectura (Día 11) y cambios operativos (Día 12). */
class ViajesRepository
{
    /** GET /viajes?conductor_id=&vehiculo_id=&ruta_id=&estado=&fecha= */
    public function all(Request $request, Response $response): Response
    {
        $filters = $request->getQueryParams();

        return $this->run($response, function () use ($filters) {
            return (new ViajesController())->all($filters);
        });
    }

    /** GET /viajes/{id} */
    public function show(Request $request, Response $response, array $args): Response
    {
        return $this->run($response, function () use ($args) {
            return (new ViajesController())->find((int) ($args['id'] ?? 0));
        });
    }

    /** POST /viajes/{id}/iniciar — el cuerpo es opcional. */
    public function iniciar(Request $request, Response $response, array $args): Response
    {
        $body = $request->getParsedBody();
        $body = is_array($body) ? $body : [];

        return $this->run($response, function () use ($body, $args) {
            return (new ViajesController())->iniciar((int) ($args['id'] ?? 0), $body);
        });
    }

    /** PATCH /viajes/{id}/estado — body `{ "estado": "..." }`. */
    public function cambiarEstado(Request $request, Response $response, array $args): Response
    {
        $body = $request->getParsedBody();

        if (!is_array($body)) {
            return $this->json($response, ['message' => 'Cuerpo JSON inválido.'], 400);
        }

        return $this->run($response, function () use ($body, $args) {
            return (new ViajesController())->cambiarEstado((int) ($args['id'] ?? 0), $body);
        });
    }

    /** POST /viajes/{id}/novedades — body `{ "novedad": "...", "estado"?: "..." }`. */
    public function registrarNovedad(Request $request, Response $response, array $args): Response
    {
        $body = $request->getParsedBody();

        if (!is_array($body)) {
            return $this->json($response, ['message' => 'Cuerpo JSON inválido.'], 400);
        }

        return $this->run($response, function () use ($body, $args) {
            return (new ViajesController())->registrarNovedad((int) ($args['id'] ?? 0), $body);
        }, 201);
    }

    /** POST /viajes/{id}/finalizar — el cuerpo es opcional. */
    public function finalizar(Request $request, Response $response, array $args): Response
    {
        $body = $request->getParsedBody();
        $body = is_array($body) ? $body : [];

        return $this->run($response, function () use ($body, $args) {
            return (new ViajesController())->finalizar((int) ($args['id'] ?? 0), $body);
        });
    }

    /** Ejecuta la acción y convierte las excepciones en respuestas JSON. */
    private function run(Response $response, callable $action, int $okStatus = 200): Response
    {
        try {
            return $this->json($response, $action(), $okStatus);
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

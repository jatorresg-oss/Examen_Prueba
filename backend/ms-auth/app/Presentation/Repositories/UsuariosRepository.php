<?php

namespace App\Presentation\Repositories;

use App\Controllers\UsuariosController;
use Illuminate\Database\QueryException;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

class UsuariosRepository
{
    public function all(Request $request, Response $response, array $args): Response
    {
        try {
            $controller = new UsuariosController();
            $rows = $controller->all();

            return $this->json($response, $rows);
        } catch (QueryException $ex) {
            return $this->json($response, [
                'message' => 'No se pudo conectar con MySQL. Verifica que el servidor esté iniciado en el puerto 3306 y que la base logitrans exista.',
                'error' => $ex->getMessage(),
            ], 500);
        }
    }

    private function json(Response $response, $data, int $status = 200): Response
    {
        $payload = json_encode($data, JSON_UNESCAPED_UNICODE);
        $response->getBody()->write($payload === false ? '{}' : $payload);

        return $response
            ->withStatus($status)
            ->withHeader('Content-Type', 'application/json');
    }
}
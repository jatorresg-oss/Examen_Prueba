<?php

use App\Presentation\Repositories\SeguimientosRepository;
use App\Presentation\Repositories\ViajesRepository;
use Slim\App;
use Slim\Routing\RouteCollectorProxy;

return function (App $app) {
    $auth = require __DIR__ . '/../../Middlewares/auth.php';

    // Todos los recursos requieren token Bearer; /health queda público.
    $app->group('', function (RouteCollectorProxy $group) {
        // Lectura de viajes (Día 11).
        $group->get('/viajes', [ViajesRepository::class, 'all']);
        $group->get('/viajes/{id}', [ViajesRepository::class, 'show']);

        // Cambios operativos (Día 12).
        $group->post('/viajes/{id}/iniciar', [ViajesRepository::class, 'iniciar']);
        $group->patch('/viajes/{id}/estado', [ViajesRepository::class, 'cambiarEstado']);
        $group->post('/viajes/{id}/novedades', [ViajesRepository::class, 'registrarNovedad']);
        $group->post('/viajes/{id}/finalizar', [ViajesRepository::class, 'finalizar']);

        // Historial y consulta de novedades (Día 13).
        $group->get('/viajes/{id}/historial', [SeguimientosRepository::class, 'historial']);
        $group->get('/seguimientos', [SeguimientosRepository::class, 'all']);
    })->add($auth);
};

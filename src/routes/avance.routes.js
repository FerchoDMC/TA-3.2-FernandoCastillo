/**
 * Rutas de Avances con RLS
 * TA-3.2 - Sistema de Gestión de Proyectos de Titulación
 */

import { pool } from '../config/database.js';
import { buildRLSFilter, verifyOwnership, hasPermission } from '../middleware/rls.js';

export default async function avanceRoutes(fastify, options) {
    // Todas las rutas requieren autenticación
    fastify.addHook('onRequest', fastify.authenticate);

    /**
     * GET /api/avances
     * Obtiene avances con filtro RLS
     */
    fastify.get('/', async (request, reply) => {
        try {
            const { clause, params } = buildRLSFilter(request.user, 'avances');

            const [avances] = await pool.execute(
                `SELECT a.*, p.titulo as propuesta_titulo
                 FROM avances a
                 INNER JOIN propuestas p ON a.propuesta_id = p.id
                 WHERE ${clause}
                 ORDER BY a.semana ASC`,
                params
            );

            return reply.status(200).send({
                message: 'Avances obtenidos con RLS',
                rol: request.user.rol,
                count: avances.length,
                avances
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al obtener avances',
                details: error.message
            });
        }
    });

    /**
     * POST /api/avances
     * Crea un nuevo avance (solo ESTUDIANTE)
     */
    fastify.post('/', async (request, reply) => {
        if (!hasPermission(request.user, 'create', 'avances')) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'No tienes permiso para crear avances'
            });
        }

        const {
            semana,
            contenido,
            archivoUrl,
            propuestaId,
            tutorId,
            docenteId
        } = request.body;

        // Verificar que la propuesta pertenece al estudiante
        const isOwner = await verifyOwnership(request.user, propuestaId, 'propuestas');
        if (!isOwner) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'Solo puedes crear avances para tus propias propuestas'
            });
        }

        try {
            const [result] = await pool.execute(
                `INSERT INTO avances 
                (semana, contenido, archivo_url, propuesta_id, tutor_id, docente_id, estado)
                VALUES (?, ?, ?, ?, ?, ?, 'ENTREGADO')`,
                [semana, contenido, archivoUrl, propuestaId, tutorId, docenteId]
            );

            return reply.status(201).send({
                message: 'Avance creado exitosamente',
                avanceId: result.insertId
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al crear avance',
                details: error.message
            });
        }
    });

    /**
     * PUT /api/avances/:id
     * Actualiza un avance (estudiante propietario, tutor o docente asignado)
     */
    fastify.put('/:id', async (request, reply) => {
        const { id } = request.params;

        if (!hasPermission(request.user, 'update', 'avances')) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'No tienes permiso para actualizar avances'
            });
        }

        // Verificar ownership
        if (request.user.rol !== 'DIRECTOR' && request.user.rol !== 'COORDINADOR') {
            const isOwner = await verifyOwnership(request.user, id, 'avances');
            if (!isOwner) {
                return reply.status(403).send({
                    error: 'Forbidden',
                    message: 'No tienes permiso para actualizar este avance'
                });
            }
        }

        const { calificacion, comentarios, estado } = request.body;

        try {
            // Tutores y docentes solo pueden actualizar calificación y comentarios
            if (request.user.rol === 'TUTOR' || request.user.rol === 'DOCENTE_INTEGRACION') {
                await pool.execute(
                    'UPDATE avances SET calificacion = ?, comentarios = ? WHERE id = ?',
                    [calificacion, comentarios, id]
                );
            } else {
                // Estudiantes pueden actualizar todo (excepto calificación)
                await pool.execute(
                    'UPDATE avances SET estado = ?, comentarios = ? WHERE id = ?',
                    [estado, comentarios, id]
                );
            }

            return reply.status(200).send({
                message: 'Avance actualizado exitosamente'
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al actualizar avance',
                details: error.message
            });
        }
    });
}

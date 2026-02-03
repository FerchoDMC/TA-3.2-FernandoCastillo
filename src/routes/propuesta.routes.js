/**
 * Rutas de Propuestas con RLS
 * TA-3.2 - Sistema de Gestión de Proyectos de Titulación
 */

import { pool } from '../config/database.js';
import { buildRLSFilter, verifyOwnership, hasPermission } from '../middleware/rls.js';

export default async function propuestaRoutes(fastify, options) {
    // Todas las rutas requieren autenticación
    fastify.addHook('onRequest', fastify.authenticate);

    /**
     * GET /api/propuestas
     * Obtiene propuestas con filtro RLS según el rol del usuario
     */
    fastify.get('/', async (request, reply) => {
        try {
            const { clause, params } = buildRLSFilter(request.user, 'propuestas');

            const [propuestas] = await pool.execute(
                `SELECT p.*, e.semestre, u.nombres, u.apellidos 
                 FROM propuestas p
                 INNER JOIN estudiantes e ON p.estudiante_id = e.id
                 INNER JOIN usuarios u ON e.usuario_id = u.id
                 WHERE ${clause}
                 ORDER BY p.fecha_publicacion DESC`,
                params
            );

            return reply.status(200).send({
                message: 'Propuestas obtenidas con RLS',
                userId: request.user.id,
                rol: request.user.rol,
                rlsApplied: clause,
                count: propuestas.length,
                propuestas
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al obtener propuestas',
                details: error.message
            });
        }
    });

    /**
     * GET /api/propuestas/:id
     * Obtiene una propuesta específica (con verificación de acceso)
     */
    fastify.get('/:id', async (request, reply) => {
        const { id } = request.params;

        try {
            const { clause, params } = buildRLSFilter(request.user, 'propuestas');

            const [propuestas] = await pool.execute(
                `SELECT p.*, e.semestre, u.nombres, u.apellidos, u.correo_institucional
                 FROM propuestas p
                 INNER JOIN estudiantes e ON p.estudiante_id = e.id
                 INNER JOIN usuarios u ON e.usuario_id = u.id
                 WHERE p.id = ? AND ${clause}`,
                [id, ...params]
            );

            if (propuestas.length === 0) {
                return reply.status(404).send({
                    error: 'Not Found',
                    message: 'Propuesta no encontrada o sin acceso'
                });
            }

            return reply.status(200).send(propuestas[0]);

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al obtener propuesta',
                details: error.message
            });
        }
    });

    /**
     * POST /api/propuestas
     * Crea una nueva propuesta (solo ESTUDIANTE)
     */
    fastify.post('/', async (request, reply) => {
        if (!hasPermission(request.user, 'create', 'propuestas')) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'No tienes permiso para crear propuestas'
            });
        }

        const {
            titulo,
            objetivos,
            problematica,
            areaInvestigacion,
            alcance,
            archivoUrl
        } = request.body;

        try {
            const [result] = await pool.execute(
                `INSERT INTO propuestas 
                (titulo, objetivos, problematica, area_investigacion, alcance, archivo_url, estudiante_id, estado)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDIENTE')`,
                [titulo, objetivos, problematica, areaInvestigacion, alcance, archivoUrl, request.user.estudianteId]
            );

            return reply.status(201).send({
                message: 'Propuesta creada exitosamente',
                propuestaId: result.insertId
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al crear propuesta',
                details: error.message
            });
        }
    });

    /**
     * PUT /api/propuestas/:id
     * Actualiza una propuesta (con verificación de ownership)
     */
    fastify.put('/:id', async (request, reply) => {
        const { id } = request.params;

        if (!hasPermission(request.user, 'update', 'propuestas')) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'No tienes permiso para actualizar propuestas'
            });
        }

        // Verificar ownership si no es admin
        if (request.user.rol !== 'DIRECTOR' && request.user.rol !== 'COORDINADOR') {
            const isOwner = await verifyOwnership(request.user, id, 'propuestas');
            if (!isOwner) {
                return reply.status(403).send({
                    error: 'Forbidden',
                    message: 'No tienes permiso para actualizar esta propuesta'
                });
            }
        }

        const {
            titulo,
            objetivos,
            problematica,
            areaInvestigacion,
            alcance,
            archivoUrl,
            estado
        } = request.body;

        try {
            await pool.execute(
                `UPDATE propuestas 
                SET titulo = ?, objetivos = ?, problematica = ?, 
                    area_investigacion = ?, alcance = ?, archivo_url = ?, estado = ?
                WHERE id = ?`,
                [titulo, objetivos, problematica, areaInvestigacion, alcance, archivoUrl, estado, id]
            );

            return reply.status(200).send({
                message: 'Propuesta actualizada exitosamente'
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al actualizar propuesta',
                details: error.message
            });
        }
    });

    /**
     * DELETE /api/propuestas/:id
     * Elimina una propuesta (solo COORDINADOR/DIRECTOR o propietario)
     */
    fastify.delete('/:id', async (request, reply) => {
        const { id } = request.params;

        // Solo DIRECTOR, COORDINADOR o el propietario pueden eliminar
        if (request.user.rol !== 'DIRECTOR' && request.user.rol !== 'COORDINADOR') {
            const isOwner = await verifyOwnership(request.user, id, 'propuestas');
            if (!isOwner) {
                return reply.status(403).send({
                    error: 'Forbidden',
                    message: 'No tienes permiso para eliminar esta propuesta'
                });
            }
        }

        try {
            await pool.execute('DELETE FROM propuestas WHERE id = ?', [id]);

            return reply.status(200).send({
                message: 'Propuesta eliminada exitosamente'
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al eliminar propuesta',
                details: error.message
            });
        }
    });
}

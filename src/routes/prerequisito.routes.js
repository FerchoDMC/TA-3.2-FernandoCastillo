/**
 * Rutas de Prerequisitos con RLS
 * TA-3.2 - Sistema de Gestión de Proyectos de Titulación
 */

import { pool } from '../config/database.js';
import { buildRLSFilter, verifyOwnership, hasPermission } from '../middleware/rls.js';

export default async function prerequisitoRoutes(fastify, options) {
    // Todas las rutas requieren autenticación
    fastify.addHook('onRequest', fastify.authenticate);

    /**
     * GET /api/prerequisitos
     * Obtiene prerequisitos con filtro RLS
     */
    fastify.get('/', async (request, reply) => {
        try {
            const { clause, params } = buildRLSFilter(request.user, 'prerequisitos');

            const [prerequisitos] = await pool.execute(
                `SELECT pr.*, 
                        e.usuario_id,
                        CONCAT(u.nombres, ' ', u.apellidos) as estudiante_nombre
                 FROM prerequisitos pr
                 INNER JOIN estudiantes e ON pr.estudiante_id = e.id
                 INNER JOIN usuarios u ON e.usuario_id = u.id
                 WHERE ${clause}
                 ORDER BY pr.cumplido ASC, pr.nombre ASC`,
                params
            );

            return reply.status(200).send({
                message: 'Prerequisitos obtenidos con RLS',
                rol: request.user.rol,
                count: prerequisitos.length,
                prerequisitos
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al obtener prerequisitos',
                details: error.message
            });
        }
    });

    /**
     * GET /api/prerequisitos/:id
     * Obtiene un prerequisito específico
     */
    fastify.get('/:id', async (request, reply) => {
        const { id } = request.params;

        try {
            // Verificar que el usuario tiene acceso a este prerequisito
            if (request.user.rol === 'ESTUDIANTE') {
                const isOwner = await verifyOwnership(request.user, id, 'prerequisitos');
                if (!isOwner) {
                    return reply.status(403).send({
                        error: 'Forbidden',
                        message: 'No tienes permiso para ver este prerequisito'
                    });
                }
            }

            const [prerequisitos] = await pool.execute(
                `SELECT pr.*, 
                        e.usuario_id,
                        CONCAT(u.nombres, ' ', u.apellidos) as estudiante_nombre
                 FROM prerequisitos pr
                 INNER JOIN estudiantes e ON pr.estudiante_id = e.id
                 INNER JOIN usuarios u ON e.usuario_id = u.id
                 WHERE pr.id = ?`,
                [id]
            );

            if (prerequisitos.length === 0) {
                return reply.status(404).send({
                    error: 'Not Found',
                    message: 'Prerequisito no encontrado'
                });
            }

            return reply.status(200).send({
                message: 'Prerequisito obtenido exitosamente',
                prerequisito: prerequisitos[0]
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al obtener prerequisito',
                details: error.message
            });
        }
    });

    /**
     * POST /api/prerequisitos
     * Crea un nuevo prerequisito (solo ESTUDIANTE)
     */
    fastify.post('/', async (request, reply) => {
        if (!hasPermission(request.user, 'create', 'prerequisitos')) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'No tienes permiso para crear prerequisitos'
            });
        }

        const {
            nombre,
            descripcion,
            cumplido,
            archivoUrl
        } = request.body;

        // Validar datos requeridos
        if (!nombre) {
            return reply.status(400).send({
                error: 'Bad Request',
                message: 'El nombre del prerequisito es requerido'
            });
        }

        try {
            const [result] = await pool.execute(
                `INSERT INTO prerequisitos 
                (nombre, descripcion, cumplido, archivo_url, estudiante_id)
                VALUES (?, ?, ?, ?, ?)`,
                [
                    nombre,
                    descripcion || null,
                    cumplido || false,
                    archivoUrl || null,
                    request.user.estudianteId
                ]
            );

            return reply.status(201).send({
                message: 'Prerequisito creado exitosamente',
                prerequisitoId: result.insertId
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al crear prerequisito',
                details: error.message
            });
        }
    });

    /**
     * PUT /api/prerequisitos/:id
     * Actualiza un prerequisito (solo el estudiante propietario)
     */
    fastify.put('/:id', async (request, reply) => {
        const { id } = request.params;

        if (!hasPermission(request.user, 'update', 'prerequisitos')) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'No tienes permiso para actualizar prerequisitos'
            });
        }

        // Verificar ownership (excepto roles administrativos)
        if (request.user.rol !== 'DIRECTOR' && request.user.rol !== 'COORDINADOR') {
            const isOwner = await verifyOwnership(request.user, id, 'prerequisitos');
            if (!isOwner) {
                return reply.status(403).send({
                    error: 'Forbidden',
                    message: 'No tienes permiso para actualizar este prerequisito'
                });
            }
        }

        const { nombre, descripcion, cumplido, archivoUrl } = request.body;

        // Validar que al menos un campo se está actualizando
        if (!nombre && descripcion === undefined && cumplido === undefined && !archivoUrl) {
            return reply.status(400).send({
                error: 'Bad Request',
                message: 'Debes proporcionar al menos un campo para actualizar'
            });
        }

        try {
            // Construir query dinámicamente
            const updates = [];
            const values = [];

            if (nombre) {
                updates.push('nombre = ?');
                values.push(nombre);
            }
            if (descripcion !== undefined) {
                updates.push('descripcion = ?');
                values.push(descripcion);
            }
            if (cumplido !== undefined) {
                updates.push('cumplido = ?');
                values.push(cumplido);
            }
            if (archivoUrl !== undefined) {
                updates.push('archivo_url = ?');
                values.push(archivoUrl);
            }

            values.push(id);

            await pool.execute(
                `UPDATE prerequisitos SET ${updates.join(', ')} WHERE id = ?`,
                values
            );

            return reply.status(200).send({
                message: 'Prerequisito actualizado exitosamente'
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al actualizar prerequisito',
                details: error.message
            });
        }
    });

    /**
     * DELETE /api/prerequisitos/:id
     * Elimina un prerequisito (solo el estudiante propietario)
     */
    fastify.delete('/:id', async (request, reply) => {
        const { id } = request.params;

        if (!hasPermission(request.user, 'delete', 'prerequisitos')) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'No tienes permiso para eliminar prerequisitos'
            });
        }

        // Verificar ownership (excepto roles administrativos)
        if (request.user.rol !== 'DIRECTOR' && request.user.rol !== 'COORDINADOR') {
            const isOwner = await verifyOwnership(request.user, id, 'prerequisitos');
            if (!isOwner) {
                return reply.status(403).send({
                    error: 'Forbidden',
                    message: 'No tienes permiso para eliminar este prerequisito'
                });
            }
        }

        try {
            const [result] = await pool.execute(
                'DELETE FROM prerequisitos WHERE id = ?',
                [id]
            );

            if (result.affectedRows === 0) {
                return reply.status(404).send({
                    error: 'Not Found',
                    message: 'Prerequisito no encontrado'
                });
            }

            return reply.status(200).send({
                message: 'Prerequisito eliminado exitosamente'
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al eliminar prerequisito',
                details: error.message
            });
        }
    });

    /**
     * GET /api/prerequisitos/estudiante/:estudianteId
     * Obtiene todos los prerequisitos de un estudiante específico
     * (útil para tutores y administradores)
     */
    fastify.get('/estudiante/:estudianteId', async (request, reply) => {
        const { estudianteId } = request.params;

        // Solo ciertos roles pueden ver prerequisitos de otros estudiantes
        if (request.user.rol === 'ESTUDIANTE' && request.user.estudianteId !== parseInt(estudianteId)) {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'Solo puedes ver tus propios prerequisitos'
            });
        }

        try {
            const [prerequisitos] = await pool.execute(
                `SELECT pr.*, 
                        CONCAT(u.nombres, ' ', u.apellidos) as estudiante_nombre
                 FROM prerequisitos pr
                 INNER JOIN estudiantes e ON pr.estudiante_id = e.id
                 INNER JOIN usuarios u ON e.usuario_id = u.id
                 WHERE pr.estudiante_id = ?
                 ORDER BY pr.cumplido ASC, pr.nombre ASC`,
                [estudianteId]
            );

            return reply.status(200).send({
                message: 'Prerequisitos del estudiante obtenidos',
                count: prerequisitos.length,
                prerequisitos
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al obtener prerequisitos del estudiante',
                details: error.message
            });
        }
    });

    /**
     * GET /api/prerequisitos/resumen/estadisticas
     * Obtiene estadísticas de prerequisitos del usuario autenticado
     */
    fastify.get('/resumen/estadisticas', async (request, reply) => {
        if (request.user.rol !== 'ESTUDIANTE') {
            return reply.status(403).send({
                error: 'Forbidden',
                message: 'Solo los estudiantes pueden ver sus estadísticas'
            });
        }

        try {
            const [stats] = await pool.execute(
                `SELECT 
                    COUNT(*) as total,
                    SUM(CASE WHEN cumplido = 1 THEN 1 ELSE 0 END) as cumplidos,
                    SUM(CASE WHEN cumplido = 0 THEN 1 ELSE 0 END) as pendientes,
                    ROUND((SUM(CASE WHEN cumplido = 1 THEN 1 ELSE 0 END) / COUNT(*)) * 100, 2) as porcentaje_cumplimiento
                 FROM prerequisitos
                 WHERE estudiante_id = ?`,
                [request.user.estudianteId]
            );

            return reply.status(200).send({
                message: 'Estadísticas de prerequisitos obtenidas',
                estadisticas: stats[0]
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al obtener estadísticas',
                details: error.message
            });
        }
    });
}

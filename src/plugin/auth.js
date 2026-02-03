/**
 * Plugin de autenticación JWT para Fastify
 * TA-3.2 - Sistema de Gestión de Proyectos de Titulación
 */

import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import { pool } from '../config/database.js';

async function authPlugin(fastify, options) {
    // Registrar plugin JWT
    fastify.register(jwt, {
        secret: process.env.JWT_SECRET || 'tu_secreto_super_seguro_cambialo_en_produccion'
    });

    // Decorador para autenticación
    fastify.decorate('authenticate', async function (request, reply) {
        try {
            await request.jwtVerify();

            // El token contiene: { userId, rol }
            const { userId, rol } = request.user;

            // Obtener información adicional del usuario según su rol
            const userInfo = await enrichUserInfo(userId, rol);

            // Sobrescribir request.user con información completa
            request.user = {
                id: userId,
                rol: rol,
                ...userInfo
            };

        } catch (err) {
            reply.status(401).send({
                error: 'Unauthorized',
                message: 'Token inválido o expirado'
            });
        }
    });
}

/**
 * Enriquece la información del usuario con sus IDs específicos según el rol
 */
async function enrichUserInfo(userId, rol) {
    const info = { userId };

    try {
        switch (rol) {
            case 'ESTUDIANTE': {
                const [rows] = await pool.query(
                    'SELECT id FROM estudiantes WHERE usuario_id = ?',
                    [userId]
                );
                if (rows.length > 0) {
                    info.estudianteId = rows[0].id;
                }
                break;
            }

            case 'TUTOR': {
                const [rows] = await pool.query(
                    'SELECT id FROM tutores WHERE usuario_id = ?',
                    [userId]
                );
                if (rows.length > 0) {
                    info.tutorId = rows[0].id;
                }
                break;
            }

            case 'DIRECTOR': {
                const [rows] = await pool.query(
                    'SELECT id FROM directores WHERE usuario_id = ?',
                    [userId]
                );
                if (rows.length > 0) {
                    info.directorId = rows[0].id;
                }
                break;
            }

            case 'COORDINADOR': {
                const [rows] = await pool.query(
                    'SELECT id FROM coordinadores WHERE usuario_id = ?',
                    [userId]
                );
                if (rows.length > 0) {
                    info.coordinadorId = rows[0].id;
                }
                break;
            }

            case 'COMITE': {
                const [rows] = await pool.query(
                    'SELECT id FROM miembros_comite WHERE usuario_id = ?',
                    [userId]
                );
                if (rows.length > 0) {
                    info.comiteId = rows[0].id;
                }
                break;
            }

            case 'DOCENTE_INTEGRACION': {
                const [rows] = await pool.query(
                    'SELECT id FROM docentes WHERE usuario_id = ?',
                    [userId]
                );
                if (rows.length > 0) {
                    info.docenteId = rows[0].id;
                }
                break;
            }
        }
    } catch (error) {
        console.error('Error enriching user info:', error);
    }

    return info;
}

export default fp(authPlugin);

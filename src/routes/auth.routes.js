/**
 * Rutas de Autenticación
 * TA-3.2 - Sistema de Gestión de Proyectos de Titulación
 */

import bcrypt from 'bcryptjs';
import { pool } from '../config/database.js';

export default async function authRoutes(fastify, options) {

    /**
     * POST /api/auth/register
     * Registra un nuevo usuario
     */
    fastify.post('/register', async (request, reply) => {
        const {
            nombres,
            apellidos,
            correoInstitucional,
            clave,
            rol,
            semestre // Solo para estudiantes
        } = request.body;

        // Validación básica
        if (!nombres || !apellidos || !correoInstitucional || !clave || !rol) {
            return reply.status(400).send({
                error: 'Bad Request',
                message: 'Todos los campos son requeridos'
            });
        }

        // Validar rol
        const rolesValidos = ['ESTUDIANTE', 'TUTOR', 'DIRECTOR', 'COORDINADOR', 'COMITE', 'DOCENTE_INTEGRACION'];
        if (!rolesValidos.includes(rol)) {
            return reply.status(400).send({
                error: 'Bad Request',
                message: 'Rol no válido'
            });
        }

        try {
            // Verificar si el correo ya existe
            const [existingUsers] = await pool.query(
                'SELECT id FROM usuarios WHERE correo_institucional = ?',
                [correoInstitucional]
            );

            if (existingUsers.length > 0) {
                return reply.status(409).send({
                    error: 'Conflict',
                    message: 'El correo institucional ya está registrado'
                });
            }

            // Hash de la contraseña
            const claveHash = await bcrypt.hash(clave, 10);

            // Insertar usuario
            const [userResult] = await pool.execute(
                `INSERT INTO usuarios (nombres, apellidos, correo_institucional, clave, rol)
                 VALUES (?, ?, ?, ?, ?)`,
                [nombres, apellidos, correoInstitucional, claveHash, rol]
            );

            const userId = userResult.insertId;

            // Crear registro en tabla específica según el rol
            switch (rol) {
                case 'ESTUDIANTE':
                    await pool.execute(
                        'INSERT INTO estudiantes (usuario_id, semestre) VALUES (?, ?)',
                        [userId, semestre || null]
                    );
                    break;
                case 'TUTOR':
                    await pool.execute('INSERT INTO tutores (usuario_id) VALUES (?)', [userId]);
                    break;
                case 'DIRECTOR':
                    await pool.execute('INSERT INTO directores (usuario_id) VALUES (?)', [userId]);
                    break;
                case 'COORDINADOR':
                    await pool.execute('INSERT INTO coordinadores (usuario_id) VALUES (?)', [userId]);
                    break;
                case 'COMITE':
                    await pool.execute('INSERT INTO miembros_comite (usuario_id) VALUES (?)', [userId]);
                    break;
                case 'DOCENTE_INTEGRACION':
                    await pool.execute('INSERT INTO docentes (usuario_id) VALUES (?)', [userId]);
                    break;
            }

            return reply.status(201).send({
                message: 'Usuario registrado exitosamente',
                userId: userId,
                rol: rol
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al registrar usuario',
                details: error.message
            });
        }
    });

    /**
     * POST /api/auth/login
     * Inicia sesión y devuelve un token JWT
     */
    fastify.post('/login', async (request, reply) => {
        const { correoInstitucional, clave } = request.body;

        if (!correoInstitucional || !clave) {
            return reply.status(400).send({
                error: 'Bad Request',
                message: 'Correo y contraseña son requeridos'
            });
        }

        try {
            // Buscar usuario
            const [users] = await pool.query(
                'SELECT id, nombres, apellidos, correo_institucional, clave, rol FROM usuarios WHERE correo_institucional = ?',
                [correoInstitucional]
            );

            if (users.length === 0) {
                return reply.status(401).send({
                    error: 'Unauthorized',
                    message: 'Credenciales inválidas'
                });
            }

            const user = users[0];

            // Verificar contraseña
            const claveValida = await bcrypt.compare(clave, user.clave);
            if (!claveValida) {
                return reply.status(401).send({
                    error: 'Unauthorized',
                    message: 'Credenciales inválidas'
                });
            }

            // Generar token JWT
            const token = fastify.jwt.sign(
                {
                    userId: user.id,
                    rol: user.rol
                },
                {
                    expiresIn: '24h'
                }
            );

            return reply.status(200).send({
                message: 'Login exitoso',
                token: token,
                user: {
                    id: user.id,
                    nombres: user.nombres,
                    apellidos: user.apellidos,
                    correoInstitucional: user.correo_institucional,
                    rol: user.rol
                }
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al iniciar sesión',
                details: error.message
            });
        }
    });

    /**
     * GET /api/auth/me
     * Obtiene información del usuario autenticado
     */
    fastify.get('/me', {
        onRequest: [fastify.authenticate]
    }, async (request, reply) => {
        try {
            const [users] = await pool.query(
                'SELECT id, nombres, apellidos, correo_institucional, rol FROM usuarios WHERE id = ?',
                [request.user.id]
            );

            if (users.length === 0) {
                return reply.status(404).send({
                    error: 'Not Found',
                    message: 'Usuario no encontrado'
                });
            }

            return reply.status(200).send({
                user: users[0],
                additionalInfo: request.user
            });

        } catch (error) {
            return reply.status(500).send({
                error: 'Internal Server Error',
                message: 'Error al obtener información del usuario',
                details: error.message
            });
        }
    });
}

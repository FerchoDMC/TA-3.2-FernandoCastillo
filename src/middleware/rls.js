/* 
 * Row-Level Security Middleware para TA-3.2
 * Sistema de Gestión de Proyectos de Titulación
 * 
 * Implementa filtrado dinámico de datos basado en roles:
 * - ESTUDIANTE: Solo ve sus propios datos
 * - TUTOR: Ve avances asignados a él
 * - DIRECTOR/COORDINADOR: Acceso completo
 * - MIEMBRO_COMITE: Ve solo sus evaluaciones
 * - DOCENTE_INTEGRACION: Ve avances que debe calificar
 */

import { pool } from '../config/database.js';

/**
 * Construye filtros SQL dinámicos basados en el rol y la entidad
 * @param {Object} user - Usuario autenticado {id, rol, estudianteId?, tutorId?, etc.}
 * @param {string} entity - Nombre de la entidad ('propuestas', 'avances', etc.)
 * @returns {Object} {clause: string, params: Array}
 */
export function buildRLSFilter(user, entity) {
    // Roles administrativos tienen acceso completo
    if (user.rol === 'DIRECTOR' || user.rol === 'COORDINADOR') {
        return { clause: '1=1', params: [] };
    }

    switch (entity) {
        case 'propuestas':
            return buildPropuestasFilter(user);

        case 'avances':
            return buildAvancesFilter(user);

        case 'prerequisitos':
            return buildPrerequisitosFilter(user);

        case 'propuesta_evaluaciones':
            return buildEvaluacionesFilter(user);

        case 'estudiantes':
            return buildEstudiantesFilter(user);

        default:
            // Por defecto, sin acceso
            return { clause: '1=0', params: [] };
    }
}

/**
 * Filtros específicos por entidad
 */
function buildPropuestasFilter(user) {
    switch (user.rol) {
        case 'ESTUDIANTE':
            if (!user.estudianteId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'estudiante_id = ?',
                params: [user.estudianteId]
            };

        case 'TUTOR':
            // Tutores ven propuestas donde han revisado avances
            if (!user.tutorId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'id IN (SELECT DISTINCT propuesta_id FROM avances WHERE tutor_id = ?)',
                params: [user.tutorId]
            };

        case 'COMITE':
            // Miembros del comité ven propuestas que han evaluado
            if (!user.comiteId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'id IN (SELECT DISTINCT propuesta_id FROM propuesta_evaluaciones WHERE miembro_comite_id = ?)',
                params: [user.comiteId]
            };

        case 'DOCENTE_INTEGRACION':
            // Docentes ven propuestas con avances que califican
            if (!user.docenteId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'id IN (SELECT DISTINCT propuesta_id FROM avances WHERE docente_id = ?)',
                params: [user.docenteId]
            };

        default:
            return { clause: '1=0', params: [] };
    }
}

function buildAvancesFilter(user) {
    switch (user.rol) {
        case 'ESTUDIANTE':
            if (!user.estudianteId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'propuesta_id IN (SELECT id FROM propuestas WHERE estudiante_id = ?)',
                params: [user.estudianteId]
            };

        case 'TUTOR':
            if (!user.tutorId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'tutor_id = ?',
                params: [user.tutorId]
            };

        case 'DOCENTE_INTEGRACION':
            if (!user.docenteId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'docente_id = ?',
                params: [user.docenteId]
            };

        default:
            return { clause: '1=0', params: [] };
    }
}

function buildPrerequisitosFilter(user) {
    if (user.rol === 'ESTUDIANTE') {
        if (!user.estudianteId) {
            return { clause: '1=0', params: [] };
        }
        return {
            clause: 'estudiante_id = ?',
            params: [user.estudianteId]
        };
    }

    // Otros roles pueden ver todos los prerequisitos (solo lectura)
    return { clause: '1=1', params: [] };
}

function buildEvaluacionesFilter(user) {
    if (user.rol === 'COMITE') {
        if (!user.comiteId) {
            return { clause: '1=0', params: [] };
        }
        return {
            clause: 'miembro_comite_id = ?',
            params: [user.comiteId]
        };
    }

    // Otros roles (DIRECTOR, COORDINADOR) ya se manejan arriba
    return { clause: '1=0', params: [] };
}

function buildEstudiantesFilter(user) {
    switch (user.rol) {
        case 'ESTUDIANTE':
            if (!user.estudianteId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'id = ?',
                params: [user.estudianteId]
            };

        case 'TUTOR':
            // Tutores ven estudiantes cuyas propuestas revisan
            if (!user.tutorId) {
                return { clause: '1=0', params: [] };
            }
            return {
                clause: 'id IN (SELECT DISTINCT e.id FROM estudiantes e INNER JOIN propuestas p ON e.id = p.estudiante_id INNER JOIN avances a ON p.id = a.propuesta_id WHERE a.tutor_id = ?)',
                params: [user.tutorId]
            };

        default:
            return { clause: '1=0', params: [] };
    }
}

/**
 * Verifica si un usuario es propietario de un registro específico
 * @param {Object} user - Usuario autenticado
 * @param {number} recordId - ID del registro a verificar
 * @param {string} table - Nombre de la tabla
 * @returns {Promise<boolean>}
 */
export async function verifyOwnership(user, recordId, table) {
    try {
        switch (table) {
            case 'propuestas': {
                const [rows] = await pool.query(
                    'SELECT estudiante_id FROM propuestas WHERE id = ?',
                    [recordId]
                );
                if (rows.length === 0) return false;
                return rows[0].estudiante_id === user.estudianteId;
            }

            case 'avances': {
                if (user.rol === 'ESTUDIANTE') {
                    const [rows] = await pool.query(
                        `SELECT a.id FROM avances a 
                         INNER JOIN propuestas p ON a.propuesta_id = p.id 
                         WHERE a.id = ? AND p.estudiante_id = ?`,
                        [recordId, user.estudianteId]
                    );
                    return rows.length > 0;
                } else if (user.rol === 'TUTOR') {
                    const [rows] = await pool.query(
                        'SELECT tutor_id FROM avances WHERE id = ?',
                        [recordId]
                    );
                    if (rows.length === 0) return false;
                    return rows[0].tutor_id === user.tutorId;
                } else if (user.rol === 'DOCENTE_INTEGRACION') {
                    const [rows] = await pool.query(
                        'SELECT docente_id FROM avances WHERE id = ?',
                        [recordId]
                    );
                    if (rows.length === 0) return false;
                    return rows[0].docente_id === user.docenteId;
                }
                return false;
            }

            case 'prerequisitos': {
                const [rows] = await pool.query(
                    'SELECT estudiante_id FROM prerequisitos WHERE id = ?',
                    [recordId]
                );
                if (rows.length === 0) return false;
                return rows[0].estudiante_id === user.estudianteId;
            }

            case 'propuesta_evaluaciones': {
                const [rows] = await pool.query(
                    'SELECT miembro_comite_id FROM propuesta_evaluaciones WHERE id = ?',
                    [recordId]
                );
                if (rows.length === 0) return false;
                return rows[0].miembro_comite_id === user.comiteId;
            }

            default:
                return false;
        }
    } catch (error) {
        console.error('Error verifying ownership:', error);
        return false;
    }
}

/**
 * Verifica si un usuario tiene permisos para realizar una acción
 * @param {Object} user - Usuario autenticado
 * @param {string} action - Acción a verificar ('create', 'read', 'update', 'delete')
 * @param {string} entity - Entidad sobre la que se realiza la acción
 * @returns {boolean}
 */
export function hasPermission(user, action, entity) {
    // Directores y Coordinadores tienen todos los permisos
    if (user.rol === 'DIRECTOR' || user.rol === 'COORDINADOR') {
        return true;
    }

    const permissions = {
        'ESTUDIANTE': {
            'propuestas': ['create', 'read', 'update'],
            'avances': ['create', 'read'],
            'prerequisitos': ['create', 'read', 'update', 'delete']
        },
        'TUTOR': {
            'avances': ['read', 'update'],
            'propuestas': ['read']
        },
        'COMITE': {
            'propuesta_evaluaciones': ['create', 'read', 'update'],
            'propuestas': ['read']
        },
        'DOCENTE_INTEGRACION': {
            'avances': ['read', 'update'],
            'propuestas': ['read']
        }
    };

    const rolePermissions = permissions[user.rol];
    if (!rolePermissions) return false;

    const entityPermissions = rolePermissions[entity];
    if (!entityPermissions) return false;

    return entityPermissions.includes(action);
}

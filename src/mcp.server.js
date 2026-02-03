/**
 * Servidor MCP para TA-3.2
 * Sistema de Gestión de Proyectos de Titulación
 * 
 * Permite a agentes de IA consultar datos académicos de forma segura
 * respetando las políticas de Row-Level Security
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Configuración de la base de datos con usuario MCP
const DB_CONFIG = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER_MCP || 'mcp_agent',
    password: process.env.DB_PASSWORD_MCP || 'Agent_Secret_Pass_123!',
    database: process.env.DB_NAME || 'proyecto_titulacion',
    ssl: {
        rejectUnauthorized: false
    }
};

const server = new Server(
    {
        name: 'TA-3.2 MCP Server',
        description: 'Servidor MCP para consultas académicas seguras del sistema de titulación',
        version: '1.0.0'
    },
    {
        capabilities: {
            tools: {}
        }
    }
);

// =============================================================================
// DEFINICIÓN DE HERRAMIENTAS
// =============================================================================

server.setRequestHandler(ListToolsRequestSchema, async (request) => {
    return {
        tools: [
            {
                name: 'db_readonly',
                description: 'Consulta segura de información académica. Permite ver propuestas, avances, prerequisitos y estado de evaluaciones del usuario autenticado.',
                inputSchema: {
                    type: 'object',
                    properties: {
                        query_type: {
                            type: 'string',
                            enum: [
                                'get_my_propuestas',
                                'get_my_avances',
                                'get_propuesta_status',
                                'get_prerequisitos_status',
                                'get_avance_details',
                                'get_propuesta_summary'
                            ],
                            description: 'Tipo de consulta a realizar'
                        },
                        user_id: {
                            type: 'number',
                            description: 'ID del usuario en la tabla usuarios (obligatorio para RLS)'
                        },
                        propuesta_id: {
                            type: 'number',
                            description: 'ID de propuesta (opcional, solo para consultas específicas)'
                        },
                        avance_id: {
                            type: 'number',
                            description: 'ID de avance (opcional, solo para consultas específicas)'
                        }
                    },
                    required: ['query_type', 'user_id']
                }
            }
        ]
    };
});

// =============================================================================
// EJECUCIÓN DE HERRAMIENTAS
// =============================================================================

server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== 'db_readonly') {
        throw new Error('Herramienta no encontrada');
    }

    const inputSchema = z.object({
        query_type: z.enum([
            'get_my_propuestas',
            'get_my_avances',
            'get_propuesta_status',
            'get_prerequisitos_status',
            'get_avance_details',
            'get_propuesta_summary'
        ]),
        user_id: z.number().int().positive(),
        propuesta_id: z.number().int().positive().optional(),
        avance_id: z.number().int().positive().optional()
    });

    try {
        // Validar entrada
        const { query_type, user_id, propuesta_id, avance_id } = inputSchema.parse(
            request.params.arguments
        );

        const connection = await mysql.createConnection(DB_CONFIG);

        try {
            // CRITICAL: Establecer identidad del usuario antes de cualquier consulta
            await connection.execute('SET @app_current_user_id = ?', [user_id]);

            let result;

            switch (query_type) {
                case 'get_my_propuestas':
                    result = await getMisPropuestas(connection);
                    break;

                case 'get_my_avances':
                    result = await getMisAvances(connection);
                    break;

                case 'get_propuesta_status':
                    if (!propuesta_id) {
                        throw new Error('propuesta_id es requerido para esta consulta');
                    }
                    result = await getPropuestaStatus(connection, propuesta_id);
                    break;

                case 'get_prerequisitos_status':
                    result = await getPrerequisitosStatus(connection);
                    break;

                case 'get_avance_details':
                    if (!avance_id) {
                        throw new Error('avance_id es requerido para esta consulta');
                    }
                    result = await getAvanceDetails(connection, avance_id);
                    break;

                case 'get_propuesta_summary':
                    result = await getPropuestaSummary(connection);
                    break;

                default:
                    throw new Error('Tipo de consulta no válido');
            }

            return {
                content: [
                    {
                        type: 'text',
                        text: JSON.stringify(result, null, 2)
                    }
                ]
            };

        } finally {
            await connection.end();
        }

    } catch (error) {
        return {
            content: [
                {
                    type: 'text',
                    text: `Error al ejecutar la consulta: ${error.message}`,
                    isError: true
                }
            ]
        };
    }
});

// =============================================================================
// FUNCIONES DE CONSULTA
// =============================================================================

async function getMisPropuestas(connection) {
    const [rows] = await connection.execute(
        'SELECT * FROM propuestas_secure ORDER BY fecha_publicacion DESC'
    );
    return {
        total: rows.length,
        propuestas: rows
    };
}

async function getMisAvances(connection) {
    const [rows] = await connection.execute(
        'SELECT * FROM avances_completos_secure ORDER BY semana ASC'
    );
    return {
        total: rows.length,
        avances: rows
    };
}

async function getPropuestaStatus(connection, propuestaId) {
    const [rows] = await connection.execute(
        'SELECT * FROM propuestas_completas_secure WHERE id = ?',
        [propuestaId]
    );

    if (rows.length === 0) {
        return { error: 'Propuesta no encontrada o sin acceso' };
    }

    return rows[0];
}

async function getPrerequisitosStatus(connection) {
    const [rows] = await connection.execute(`
        SELECT 
            COUNT(*) as total,
            SUM(CASE WHEN cumplido = 1 THEN 1 ELSE 0 END) as cumplidos,
            SUM(CASE WHEN cumplido = 0 THEN 1 ELSE 0 END) as pendientes
        FROM prerequisitos_secure
    `);

    const [detalles] = await connection.execute(
        'SELECT * FROM prerequisitos_secure ORDER BY cumplido ASC, nombre ASC'
    );

    return {
        resumen: rows[0],
        detalles: detalles
    };
}

async function getAvanceDetails(connection, avanceId) {
    const [rows] = await connection.execute(
        'SELECT * FROM avances_completos_secure WHERE id = ?',
        [avanceId]
    );

    if (rows.length === 0) {
        return { error: 'Avance no encontrado o sin acceso' };
    }

    return rows[0];
}

async function getPropuestaSummary(connection) {
    const [propuestas] = await connection.execute(
        'SELECT * FROM propuestas_completas_secure'
    );

    if (propuestas.length === 0) {
        return { mensaje: 'No tienes propuestas registradas' };
    }

    const propuesta = propuestas[0];

    const [avancesStats] = await connection.execute(`
        SELECT 
            COUNT(*) as total_avances,
            SUM(CASE WHEN calificacion IS NOT NULL THEN 1 ELSE 0 END) as avances_calificados,
            AVG(calificacion) as promedio_calificacion
        FROM avances_secure
    `);

    return {
        propuesta: {
            id: propuesta.id,
            titulo: propuesta.titulo,
            estado: propuesta.estado,
            area_investigacion: propuesta.area_investigacion
        },
        estadisticas: avancesStats[0]
    };
}

// =============================================================================
// INICIO DEL SERVIDOR
// =============================================================================

async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('✓ MCP Server TA-3.2 iniciado correctamente');
}

main().catch(console.error);

/**
 * Configuración de conexión a MySQL para TA-3.2
 * Sistema de Gestión de Proyectos de Titulación
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

// Configuración del pool de conexiones
export const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'proyecto_titulacion',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    ssl: {
        rejectUnauthorized: false
    }
});

// Verificar conexión
pool.getConnection()
    .then(connection => {
        console.log('✓ Conexión a MySQL establecida correctamente');
        connection.release();
    })
    .catch(err => {
        console.error('✗ Error conectando a MySQL:', err.message);
        process.exit(1);
    });

export default pool;

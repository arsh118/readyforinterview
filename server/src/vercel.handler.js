import app from './app.js';
import connectDB from './config/db.config.js';

let databaseConnection;

const ensureDatabaseConnection = async () => {
  if (!databaseConnection) {
    databaseConnection = connectDB().catch((error) => {
      databaseConnection = undefined;
      throw error;
    });
  }

  await databaseConnection;
};

export default async function handler(request, response) {
  try {
    await ensureDatabaseConnection();
    return app(request, response);
  } catch (error) {
    console.error('API database connection failed:', error.message);

    if (!response.headersSent) {
      return response.status(503).json({
        success: false,
        message: 'The service is temporarily unavailable. Please try again shortly.',
      });
    }

    return response.end();
  }
}

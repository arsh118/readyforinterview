// ============================================
// db.config.js - MongoDB Connection
// ============================================
// Connects to MongoDB Atlas using Mongoose.
// Reference: mongoose.connect() - reference-mongodb.md
// ============================================

import mongoose from 'mongoose';

let memoryServer;

const connectToInMemoryDB = async () => {
  if (!memoryServer) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create({
      instance: {
        dbName: 'ai-mock-interview',
      },
    });
  }

  const conn = await mongoose.connect(memoryServer.getUri());
  console.error(`MongoDB Connected (memory): ${conn.connection.host}`);
};

const connectDB = async () => {
  const isDevelopment = (process.env.NODE_ENV || 'development') !== 'production';

  try {
    // Get the connection string from environment variables
    const mongoURI = process.env.MONGODB_URI;

    // Safety check: make sure the URI exists
    if (!mongoURI) {
      if (isDevelopment) {
        console.error('MONGODB_URI is not defined. Falling back to in-memory MongoDB for development.');
        await connectToInMemoryDB();
        return;
      }

      throw new Error('MONGODB_URI is not defined in your .env file');
    }

    // Connect to MongoDB
    // Mongoose 9.x handles connection options automatically
    const conn = await mongoose.connect(mongoURI);

    console.error(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);

    if (isDevelopment) {
      console.error('Falling back to in-memory MongoDB for local development.');
      await mongoose.disconnect();
      await connectToInMemoryDB();
      return;
    }

    throw error; // Let the caller handle startup or serverless request failure.
  }
};

export default connectDB;

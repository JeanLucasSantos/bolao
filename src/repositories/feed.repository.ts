import { Collection, Document } from "mongodb";
import { getActivitiesCollection } from "../database/mongo";

// Repositório do feed de atividades.
// Lê e grava eventos no MongoDB, permitindo registrar ações do sistema sem depender de uma estrutura fixa.

export interface FeedEvent {
  type: string;
  user: {
    id: string;
    name: string;
  };
  message: string;
  metadata?: Record<string, unknown>;
  points?: number;
  createdAt: Date;
}

export async function insertActivity(event: FeedEvent): Promise<void> {
  const collection: Collection<Document> = getActivitiesCollection();
  await collection.insertOne(event);
}

export async function getLatestActivities(limit = 10) {
  const collection: Collection<Document> = getActivitiesCollection();
  return collection.find().sort({ createdAt: -1 }).limit(limit).toArray();
}

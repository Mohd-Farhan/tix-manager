export interface Message {
  id: number;
  ticketId: number;
  senderId: number;
  senderUsername: string;
  content: string;
  createdAt: string;
  aiGenerated?: boolean;
  internalNote?: boolean;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  image?: string; // Base64 image data
  video?: string; // Video URL
  file?: {
    name: string;
    type: string;
    data: string; // Base64 file data
  };
  groundingMetadata?: any;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  updatedAt?: number;
  lastUpdated?: number;
  createdAt?: number;
  userId?: string;
}

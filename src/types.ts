export interface Channel {
  id: string;
  name: string;
  logo?: string;
  url: string;
  group?: string;
}

export interface Program {
  id: string;
  title: string;
  start: Date;
  end: Date;
  description?: string;
}

export interface UserFavorite {
  id: string;
  channelId: string;
  name: string;
  logo?: string;
  url: string;
}

export interface CloudRecording {
  id: string;
  channelName: string;
  programTitle: string;
  streamUrl: string;
  thumbnail?: string;
  startTime: Date;
  status: 'scheduled' | 'recording' | 'completed' | 'failed';
}

export interface EPGSource {
  id: string;
  channelId: string;
  url: string;
  lastParsed?: any;
  createdAt: any;
}

export type Category = string;

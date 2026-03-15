
export enum UserRole {
  STUDENT = 'STUDENT',
  PROFESSIONAL = 'PROFESSIONAL',
  FARMER = 'FARMER',
  INVESTOR = 'INVESTOR',
  GENERAL = 'GENERAL'
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: number;
  groundingUrls?: Array<{ uri: string; title: string }>;
  isFinancialData?: boolean;
  yieldProfitData?: YieldData[];
}

export interface YieldData {
  name: string;
  yield: number;
  profit: number;
}

export interface CommunityPost {
  id: string;
  author: string;
  role: UserRole;
  content: string;
  likes: number;
  timestamp: number;
}

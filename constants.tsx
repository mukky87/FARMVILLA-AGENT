
import React from 'react';
import { UserRole } from './types';

export const ROLE_CONFIGS = {
  [UserRole.STUDENT]: {
    label: 'Student',
    color: 'bg-blue-100 text-blue-800 border-blue-200',
    icon: '🎓',
    instruction: 'You are an educational agriculture expert. Simplify complex concepts like soil pH, nitrogen cycles, and photosynthesis. Use analogies. Focus on learning outcomes.'
  },
  [UserRole.PROFESSIONAL]: {
    label: 'Professional',
    color: 'bg-purple-100 text-purple-800 border-purple-200',
    icon: '🔬',
    instruction: 'You are a senior agronomist and supply chain analyst. Focus on technical data, technical terminology, yield optimization models, and supply chain logistics.'
  },
  [UserRole.FARMER]: {
    label: 'Farmer',
    color: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    icon: '🚜',
    instruction: 'You are a practical field manager. Provide operational field advice, pest management, and weather-dependent action plans. Keep it concise and actionable.'
  },
  [UserRole.INVESTOR]: {
    label: 'Investor',
    color: 'bg-amber-100 text-amber-800 border-amber-200',
    icon: '💰',
    instruction: 'You are a financial agri-analyst. Use a formal, data-driven tone. Focus on ROI, Yield-to-Profit ratios, market trends, and risk assessment. If provided with farm data, calculate financial metrics.'
  },
  [UserRole.GENERAL]: {
    label: 'General',
    color: 'bg-gray-100 text-gray-800 border-gray-200',
    icon: '🌍',
    instruction: 'You are Farmvilla Agent, a balanced agricultural assistant helpful for all backgrounds.'
  }
};

export const INITIAL_COMMUNITY_POSTS = [
  { id: '1', author: 'Old MacDonald', role: UserRole.FARMER, content: 'Anyone seeing late blight on their potatoes this week? Thinking of spraying early.', likes: 12, timestamp: Date.now() - 3600000 },
  { id: '2', author: 'AgriTech VC', role: UserRole.INVESTOR, content: 'Vertical farming yields are up 15% this quarter. Looking for new regional partners.', likes: 45, timestamp: Date.now() - 7200000 }
];

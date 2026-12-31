import { User } from './types';
import { get } from '@/modules/shared/common/api';

export const fetchUserAPI = (): Promise<User> => {
  return get<User>('/me');
};

import { createContext, useContext } from 'react';
import type { Household, Me } from '../api/types';

export type HouseholdContextValue = {
  household: Household;
  me: Me;
  isOwner: boolean;
  /** A member's name, or a fallback for people who have left. */
  nameOf: (userId: string) => string;
};
export const HouseholdContext = createContext<HouseholdContextValue | null>(null);

export function useHousehold(): HouseholdContextValue {
  const value = useContext(HouseholdContext);
  if (!value) throw new Error('useHousehold must be used under /h/:householdId');
  return value;
}

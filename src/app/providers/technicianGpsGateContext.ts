import { createContext, useContext } from 'react';

// React context follows portals; DOM inert alone cannot block portalled descendants.
export const TechnicianGpsGateBlockedContext = createContext(false);
export function useTechnicianGpsGateBlocked() {
  return useContext(TechnicianGpsGateBlockedContext);
}

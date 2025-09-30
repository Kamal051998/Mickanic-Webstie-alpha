import React, { useContext } from "react";

export const ClockContext = React.createContext({ clockTick: null });

export function useClockTick() {
  return useContext(ClockContext);
}
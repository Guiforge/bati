import { create } from "zustand";
import { preferences } from "@/db";

// One rule for both writers: onboarding and Settings.
export const VILLAGE_NAME_MIN_LENGTH = 3;
export const VILLAGE_NAME_MAX_LENGTH = 20;

interface UserState {
  hasFinishedOnboarding: boolean;
  villageName: string;
  /** The Sage is showing the village round: no session on offer yet. */
  tour: boolean;
  isLoaded: boolean;
  /** Leaves the first screen for the village, named `name` until the hero says otherwise. */
  startTour: (name: string) => Promise<void>;
  endTour: () => Promise<void>;
  setVillageName: (name: string) => Promise<void>;
  loadFromDatabase: () => Promise<void>;
}

export const useUserStore = create<UserState>((set) => ({
  hasFinishedOnboarding: false,
  villageName: "",
  tour: false,
  isLoaded: false,

  // Written before the state moves: the flag swaps the screen, and a failed write must leave the
  // hero where the button is. The flag goes last, so a crash in between replays the first screen.
  startTour: async (name) => {
    await preferences.setVillageName(name);
    await preferences.setVillageTour(true);
    await preferences.setHasFinishedOnboarding(true);
    set({ villageName: name, tour: true, hasFinishedOnboarding: true });
  },

  endTour: async () => {
    await preferences.setVillageTour(false);
    set({ tour: false });
  },

  setVillageName: async (name) => {
    set({ villageName: name });
    await preferences.setVillageName(name);
  },

  loadFromDatabase: async () => {
    try {
      const [hasFinished, villageName, tour] = await Promise.all([
        preferences.getHasFinishedOnboarding(),
        preferences.getVillageName(),
        preferences.getVillageTour(),
      ]);
      set({
        hasFinishedOnboarding: hasFinished,
        villageName,
        tour,
        isLoaded: true,
      });
    } catch {
      // Fallback to defaults but mark as loaded so app doesn't hang
      set({ isLoaded: true });
    }
  },
}));

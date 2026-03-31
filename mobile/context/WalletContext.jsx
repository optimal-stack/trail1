import { createContext, useContext, useEffect, useState } from "react";
import * as SecureStore from "expo-secure-store";

const STORAGE_KEY = "moneymap_selected_wallet_v1";

const WalletContext = createContext({
  selectedWallet: null,
  setSelectedWallet: () => {},
  clearSelectedWallet: () => {},
});

export function WalletProvider({ children }) {
  const [selectedWallet, setSelectedWalletState] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const raw = await SecureStore.getItemAsync(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && parsed.id) {
          setSelectedWalletState(parsed);
        }
      } catch {
        // ignore storage read errors
      }
    };
    load();
  }, []);

  const setSelectedWallet = async (wallet) => {
    const safe = wallet && wallet.id ? wallet : null;
    setSelectedWalletState(safe);
    try {
      if (safe) {
        await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(safe));
      } else {
        await SecureStore.deleteItemAsync(STORAGE_KEY);
      }
    } catch {
      // non-fatal
    }
  };

  const clearSelectedWallet = async () => {
    setSelectedWalletState(null);
    try {
      await SecureStore.deleteItemAsync(STORAGE_KEY);
    } catch {
      // non-fatal
    }
  };

  return (
    <WalletContext.Provider
      value={{
        selectedWallet,
        setSelectedWallet,
        clearSelectedWallet,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  return useContext(WalletContext);
}

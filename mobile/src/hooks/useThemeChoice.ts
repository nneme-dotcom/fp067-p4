// El tema de la app: el del móvil o, si se ha tocado el botón, el elegido. La elección se guarda en el dispositivo.
import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Theme } from '../theme';

const STORAGE_KEY = 'theme';

export function useThemeChoice() {
  const system: Theme = useColorScheme() === 'light' ? 'light' : 'dark';
  const [chosen, setChosen] = useState<Theme | null>(null);
  const [themeLoaded, setThemeLoaded] = useState(false);
  const theme = chosen ?? system;

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark') setChosen(saved);
      })
      .catch((error) => console.warn('Could not read the theme:', error))
      .finally(() => setThemeLoaded(true));
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setChosen(next);
    AsyncStorage.setItem(STORAGE_KEY, next).catch((error) => console.warn('Could not save the theme:', error));
  }

  return { theme, toggleTheme, themeLoaded };
}

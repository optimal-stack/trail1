import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useTheme } from "@/context/ThemeContext";

const SafeScreen = ({ children }) => {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingTop: insets.top, flex: 1, backgroundColor: colors.background }}>
        {children}
      </View>
    </GestureHandlerRootView>
  );
};

export default SafeScreen;

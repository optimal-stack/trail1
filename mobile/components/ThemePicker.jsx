// components/ThemePicker.jsx
import { View, Text, TouchableOpacity, Modal, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";
import { THEME_META, THEMES } from "../constants/colors";

const THEME_ORDER = [
  "coffee",
  "forest",
  "purple",
  "ocean",
  "dark",
  "sunset",
  "aurora",
  "royal",
  "rose",
  "graphite",
  "mint",
];

export default function ThemePicker({ visible, onClose }) {
  const { colors, currentTheme, setTheme } = useTheme();

  const handleSelect = (themeName) => {
    setTheme(themeName);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" }}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: colors.card,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            padding: 24,
            paddingBottom: 36,
          }}
        >
          {/* Header */}
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 20,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Ionicons name="color-palette-outline" size={22} color={colors.primary} />
              <Text
                style={{ fontSize: 18, fontWeight: "700", color: colors.text }}
              >
                Choose Theme
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={22} color={colors.textLight} />
            </TouchableOpacity>
          </View>

          {/* Theme Grid */}
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 12,
              justifyContent: "flex-start",
            }}
          >
            {THEME_ORDER.map((themeName) => {
              const meta = THEME_META[themeName];
              const theme = THEMES[themeName];
              const isSelected = currentTheme === themeName;

              return (
                <TouchableOpacity
                  key={themeName}
                  onPress={() => handleSelect(themeName)}
                  style={{
                    width: "30%",
                    borderRadius: 16,
                    overflow: "hidden",
                    borderWidth: isSelected ? 2.5 : 1.5,
                    borderColor: isSelected ? colors.primary : colors.border,
                  }}
                  activeOpacity={0.8}
                >
                  {/* Color swatches */}
                  <View style={{ flexDirection: "row", height: 44 }}>
                    {meta.preview.map((color, idx) => (
                      <View
                        key={idx}
                        style={{ flex: 1, backgroundColor: color }}
                      />
                    ))}
                  </View>

                  {/* Theme info */}
                  <View
                    style={{
                      backgroundColor: theme.background,
                      paddingVertical: 8,
                      paddingHorizontal: 6,
                      alignItems: "center",
                      flexDirection: "row",
                      justifyContent: "center",
                      gap: 4,
                    }}
                  >
                    {isSelected && (
                      <Ionicons name="checkmark-circle" size={13} color={theme.primary} />
                    )}
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: isSelected ? "700" : "500",
                        color: theme.text,
                      }}
                    >
                      {meta.label}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text
            style={{
              textAlign: "center",
              fontSize: 12,
              color: colors.textLight,
              marginTop: 18,
            }}
          >
            Theme is saved and applied across the entire app
          </Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

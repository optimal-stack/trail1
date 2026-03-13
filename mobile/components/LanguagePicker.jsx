import { useState } from "react";
import { View, Text, TouchableOpacity, Modal } from "react-native";
import i18n from "../i18n";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";

const LANGS = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "ta", label: "தமிழ்" },
  { code: "te", label: "తెలుగు" },
  { code: "bn", label: "বাংলা" },
  { code: "mr", label: "मराठी" },
  { code: "gu", label: "ગુજરાતી" },
];

export default function LanguagePicker() {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();

  return (
    <View>
      <TouchableOpacity
        onPress={() => setOpen(true)}
        style={{
          padding: 10,
          borderRadius: 20,
          backgroundColor: colors.card,
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.05,
          shadowRadius: 2,
          elevation: 1,
        }}
      >
        <Ionicons name="language" size={20} color={colors.text} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", alignItems: "center" }}>
          <View style={{ backgroundColor: colors.card, borderRadius: 12, padding: 16, width: 280 }}>
            {LANGS.map((l) => (
              <TouchableOpacity
                key={l.code}
                onPress={() => {
                  i18n.changeLanguage(l.code);
                  setOpen(false);
                }}
                style={{ paddingVertical: 10 }}
              >
                <Text style={{ color: colors.text, fontSize: 16 }}>{l.label}</Text>
              </TouchableOpacity>
            ))}

            <TouchableOpacity onPress={() => setOpen(false)} style={{ alignSelf: "flex-end", marginTop: 8 }}>
              <Text style={{ color: colors.primary }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

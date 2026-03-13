import { Modal, View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../context/ThemeContext";

export const CustomAlert = ({
  visible,
  type = "info", // "success" | "error" | "warning" | "info"
  title,
  message,
  primaryLabel,
  secondaryLabel,
  onPrimary,
  onSecondary,
  dismissOnBackdrop = true,
}) => {
  const { colors } = useTheme();

  const iconName =
    type === "success"
      ? "checkmark-circle"
      : type === "error"
      ? "alert-circle"
      : type === "warning"
      ? "warning"
      : "information-circle";

  const iconColor =
    type === "success"
      ? colors.income
      : type === "error"
      ? colors.expense
      : colors.primary;

  return (
    <Modal
      transparent
      animationType="fade"
      visible={visible}
      onRequestClose={onSecondary || onPrimary}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(15,23,42,0.35)",
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: 24,
        }}
      >
        <TouchableOpacity
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
          activeOpacity={1}
          onPress={dismissOnBackdrop ? onSecondary || onPrimary : undefined}
        />

        <View
          style={{
            width: "100%",
            borderRadius: 24,
            backgroundColor: colors.card,
            paddingHorizontal: 20,
            paddingVertical: 22,
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: 0.2,
            shadowRadius: 20,
            elevation: 8,
          }}
        >
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: "rgba(15,23,42,0.04)",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 14,
            }}
          >
            <Ionicons name={iconName} size={30} color={iconColor} />
          </View>

          <Text
            style={{
              fontSize: 18,
              fontWeight: "700",
              color: colors.text,
              marginBottom: 6,
            }}
          >
            {title}
          </Text>
          {message ? (
            <Text
              style={{
                fontSize: 14,
                color: colors.textLight,
                marginBottom: 18,
                lineHeight: 20,
              }}
            >
              {message}
            </Text>
          ) : null}

          <View
            style={{
              flexDirection: "row",
              justifyContent: secondaryLabel ? "space-between" : "flex-end",
              gap: 10,
            }}
          >
            {secondaryLabel ? (
              <TouchableOpacity
                onPress={onSecondary}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: "600",
                    color: colors.text,
                  }}
                >
                  {secondaryLabel}
                </Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              onPress={onPrimary}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 999,
                backgroundColor:
                  type === "error" || type === "warning" ? colors.expense : colors.primary,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text
                style={{
                  fontSize: 14,
                  fontWeight: "700",
                  color: colors.white,
                }}
              >
                {primaryLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};


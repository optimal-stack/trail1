import { StyleSheet } from "react-native";

export const createStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 18,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backButton: {
      padding: 6,
    },
    headerTitleWrap: {
      flex: 1,
      marginHorizontal: 12,
    },
    headerTitle: {
      color: colors.text,
      fontSize: 19,
      fontWeight: "700",
    },
    headerSubtitle: {
      color: colors.textLight,
      fontSize: 12,
      marginTop: 2,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      padding: 16,
      gap: 12,
      paddingBottom: 28,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 14,
      gap: 10,
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 16,
      fontWeight: "700",
    },
    row: {
      flexDirection: "row",
      gap: 10,
    },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 10,
      color: colors.text,
      backgroundColor: colors.white,
      fontSize: 14,
    },
    buttonPrimary: {
      backgroundColor: colors.primary,
      borderRadius: 10,
      paddingVertical: 11,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: 6,
    },
    buttonPrimaryText: {
      color: colors.white,
      fontWeight: "700",
      fontSize: 14,
    },
    buttonSecondary: {
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      paddingVertical: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.background,
      flexDirection: "row",
      gap: 6,
    },
    buttonSecondaryText: {
      color: colors.text,
      fontWeight: "700",
      fontSize: 14,
    },
    resultGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    resultTile: {
      width: "48%",
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 10,
      backgroundColor: colors.background,
      minHeight: 78,
      justifyContent: "center",
    },
    resultLabel: {
      color: colors.textLight,
      fontSize: 12,
      marginBottom: 4,
    },
    resultValue: {
      color: colors.text,
      fontSize: 15,
      fontWeight: "700",
    },
    noteText: {
      color: colors.textLight,
      fontSize: 12,
      lineHeight: 18,
    },
  });

import { styled, Text as TamaguiText } from "tamagui";

/**
 * Tamagui's native `Text` sets no family (`settings.defaultFont` is web only): it drew Roboto.
 * The weight is spelled out because a family with no weight resolves to the unloaded "NotoSans",
 * not to one of its faces.
 */
export const Text = styled(TamaguiText, { fontFamily: "body", fontWeight: "400" });

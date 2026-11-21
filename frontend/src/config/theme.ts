import type { ThemeConfig } from 'antd'

export const designTokens = {
  colors: {
    primary: '#1677ff',
    background: '#f5f7fb',
    surface: '#ffffff',
    border: '#e5eaf0',
    text: '#172b4d',
  },
  spacing: { small: 8, medium: 16, large: 24, extraLarge: 32 },
}

export const theme: ThemeConfig = {
  token: {
    colorPrimary: designTokens.colors.primary,
    colorBgLayout: designTokens.colors.background,
    colorBgContainer: designTokens.colors.surface,
    colorBorderSecondary: designTokens.colors.border,
    colorText: designTokens.colors.text,
    fontFamily:
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSize: 16,
    borderRadius: 8,
    sizeUnit: 4,
    padding: designTokens.spacing.medium,
    paddingLG: designTokens.spacing.large,
    paddingXL: designTokens.spacing.extraLarge,
  },
}

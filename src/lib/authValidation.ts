export const MAX_DISPLAY_NAME_CHARACTERS = 30;
export const MIN_PASSWORD_CHARACTERS = 6;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AuthState = {
  status: "idle" | "error";
  message: string;
  errors: string[];
};

export const initialAuthState: AuthState = {
  status: "idle",
  message: "",
  errors: [],
};

export function validateSignup({
  email,
  password,
  displayName,
}: {
  email: string;
  password: string;
  displayName: string;
}) {
  const errors: string[] = [];
  const normalizedDisplayName = displayName.trim();

  if (!EMAIL_PATTERN.test(email)) {
    errors.push("メールアドレスの形式が正しくありません。");
  }

  if (password.length < MIN_PASSWORD_CHARACTERS) {
    errors.push(`パスワードは${MIN_PASSWORD_CHARACTERS}文字以上にしてください。`);
  }

  if (normalizedDisplayName.length === 0) {
    errors.push("表示名を入力してください。");
  }

  if (normalizedDisplayName.length > MAX_DISPLAY_NAME_CHARACTERS) {
    errors.push(`表示名は${MAX_DISPLAY_NAME_CHARACTERS}文字以内にしてください。`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    normalizedDisplayName,
  };
}

export function validateLogin({
  email,
  password,
}: {
  email: string;
  password: string;
}) {
  const errors: string[] = [];

  if (!EMAIL_PATTERN.test(email)) {
    errors.push("メールアドレスの形式が正しくありません。");
  }

  if (password.length === 0) {
    errors.push("パスワードを入力してください。");
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
}

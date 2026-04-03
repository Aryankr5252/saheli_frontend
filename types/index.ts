export interface User {
  id: string;
  name: string;
  email: string;
  whatsappNumbers: {
    primary: string;
    secondary?: string;
    tertiary?: string;
  };
  createdAt: number;
  updatedAt: number;
}

export interface CodeWord {
  userId: string;
  codeWord: string;
  createdAt: number;
  updatedAt: number;
}

export interface SignupFormData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  whatsappNumber1: string;
  whatsappNumber2: string;
  whatsappNumber3: string;
}

export interface LoginFormData {
  email: string;
  password: string;
}

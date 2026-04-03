export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const validatePhoneNumber = (phone: string): boolean => {
  // Allow Indian mobile numbers (10 digits) or empty
  if (!phone) return true; // Optional field
  const phoneRegex = /^[6-9]\d{9}$/; // Indian mobile numbers
  return phoneRegex.test(phone.replace(/\D/g, ''));
};

export const validatePassword = (password: string): boolean => {
  // At least 6 characters
  return password.length >= 6;
};

export const validatePasswordMatch = (
  password: string,
  confirmPassword: string
): boolean => {
  return password === confirmPassword;
};

export const validateCodeWord = (codeWord: string): boolean => {
  // At least 1 character
  return codeWord.trim().length > 0;
};

export interface ValidationError {
  field: string;
  message: string;
}

export const validateSignupForm = (data: {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  whatsappNumber1: string;
  whatsappNumber2: string;
  whatsappNumber3: string;
}): ValidationError[] => {
  const errors: ValidationError[] = [];

  if (!data.name.trim()) {
    errors.push({ field: 'name', message: 'Name is required' });
  }

  if (!validateEmail(data.email)) {
    errors.push({ field: 'email', message: 'Invalid email address' });
  }

  if (!validatePassword(data.password)) {
    errors.push({
      field: 'password',
      message: 'Password must be at least 6 characters',
    });
  }

  if (!validatePasswordMatch(data.password, data.confirmPassword)) {
    errors.push({
      field: 'confirmPassword',
      message: 'Passwords must match',
    });
  }

  if (!validatePhoneNumber(data.whatsappNumber1)) {
    errors.push({
      field: 'whatsappNumber1',
      message: 'Invalid primary WhatsApp number',
    });
  }

  if (data.whatsappNumber2 && !validatePhoneNumber(data.whatsappNumber2)) {
    errors.push({
      field: 'whatsappNumber2',
      message: 'Invalid secondary WhatsApp number',
    });
  }

  if (data.whatsappNumber3 && !validatePhoneNumber(data.whatsappNumber3)) {
    errors.push({
      field: 'whatsappNumber3',
      message: 'Invalid tertiary WhatsApp number',
    });
  }

  return errors;
};

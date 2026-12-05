import { EmailRequest } from './EmailRequest';

export default function Forgot() {
  return <EmailRequest endpoint="/auth/password-reset" prefix="forgot" />;
}

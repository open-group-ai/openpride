import { EmailRequest } from './EmailRequest';

export default function MagicRequest() {
  return <EmailRequest endpoint="/auth/magic-link" prefix="magic" />;
}

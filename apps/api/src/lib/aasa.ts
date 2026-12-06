/** Apple App Site Association for openpride.run. `/capture/*` is added only behind FEATURE_AASA_CAPTURE=on,
 * because iOS builds released before the capture screen (openpride-ios ec4fffe) would open those links in the app
 * and show nothing useful. Turn the flag on once a build with the capture screen is distributed. */
export const AASA_APP_ID = '4W6N6K8TQ9.run.openpride.app';
const BASE_PATHS = ['/events/*', '/cities/*', '/places/*', '/organizations/*', '/groups/*', '/news/*', '/plan-invites/*', '/plans/join/*', '/passport/shared/*', '/me/*'];
export function aasaDocument(opts: { capture: boolean }) {
  const paths = opts.capture ? [...BASE_PATHS, '/capture/*'] : BASE_PATHS;
  return { applinks: { details: [{ appIDs: [AASA_APP_ID], components: paths.map((p) => ({ '/': p })) }] } };
}

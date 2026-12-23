import { redirect } from '@sveltejs/kit';

export async function load({ params }) {
  throw redirect(307, `/u/${params.server}/lifecycle`);
}

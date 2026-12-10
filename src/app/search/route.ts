import { NextResponse, type NextRequest } from 'next/server';
import { browsingUniversity } from '@/lib/campus';

/** Header search: send the query to the visitor's campus marketplace, or to campus selection. */
export async function GET(req: NextRequest) {
  const qv = (req.nextUrl.searchParams.get('q') ?? '').slice(0, 100);
  const campus = await browsingUniversity();
  const url = new URL(campus ? `/campus/${campus.slug}` : '/campuses', req.url);
  if (qv) url.searchParams.set('q', qv);
  return NextResponse.redirect(url, 303);
}

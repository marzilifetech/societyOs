/**
 * Optional cursor paging for list endpoints.
 *
 * Without `limit` a list answers exactly as it always did: the whole list as
 * a plain array, so every shipped client keeps working. With `limit`, `data`
 * is still an array — a client that already sends `limit` (the admin
 * dashboard asks `?limit=5`) simply gets that many rows — and where the next
 * page starts travels beside it as `meta.nextCursor`, which the response
 * envelope merges into its own `meta`.
 */
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const LIST_MAX_LIMIT = 200;

export class PaginationQueryDto {
  @ApiPropertyOptional({
    description: `Rows per page, 1–${LIST_MAX_LIMIT}. Leave out for the whole list, as before.`,
    minimum: 1,
    maximum: LIST_MAX_LIMIT,
    type: Number,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIST_MAX_LIMIT)
  limit?: number;

  @ApiPropertyOptional({
    description: "The previous page's meta.nextCursor.",
    maxLength: 64,
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  cursor?: string;
}

export type PageRequest = { limit?: number; cursor?: string };

export type Paged<T> = { data: T[]; meta: { limit: number; nextCursor: string | null } };

/** Newest first, the id breaking ties, so a page boundary never splits or repeats rows. */
export const NEWEST_FIRST: [{ createdAt: 'desc' }, { id: 'desc' }] = [
  { createdAt: 'desc' },
  { id: 'desc' },
];

/**
 * `take` / `cursor` / `skip` for a findMany. One row more than the page is
 * read, which says whether another page follows; the cursor row itself was
 * the last row of the previous page, so it is skipped.
 */
export function pageArgs(page: PageRequest | undefined): {
  take?: number;
  cursor?: { id: string };
  skip?: number;
} {
  if (!page?.limit) return {};
  return {
    take: page.limit + 1,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
  };
}

/** The rows as before without a limit; with one, the page and where the next starts. */
export function toPage<T extends { id: string }>(
  rows: T[],
  page: PageRequest | undefined,
): T[] | Paged<T> {
  if (!page?.limit) return rows;
  const hasMore = rows.length > page.limit;
  const data = hasMore ? rows.slice(0, page.limit) : rows;
  return {
    data,
    meta: { limit: page.limit, nextCursor: hasMore ? data[data.length - 1].id : null },
  };
}

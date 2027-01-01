/** the answer came and couldn't be read: the writer is told so. Anything else the server says (a key, a limit, a stop on the way) isn't the writer's mistake */
export const unread = (m: string) => /no JSON|valid JSON|couldn't be read|unexpected token|in JSON at|max_tokens/i.test(m);

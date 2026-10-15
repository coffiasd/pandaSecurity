import { getCollection } from "astro:content";

// Published posts (not draft, publish date in the past), newest first.
export async function getPublishedPosts() {
  const posts = await getCollection("blog", ({ data }) => {
    return !data.draft && data.publishDate < new Date();
  });
  return posts.sort(
    (a, b) => b.data.publishDate.valueOf() - a.data.publishDate.valueOf()
  );
}

import { getForgejoUserContribution } from "@snk/forgejo-user-contribution";
import type { AnimationOptions } from "@snk/gif-creator";
import { getGithubUserContribution } from "@snk/github-user-contribution";
import { getGitlabUserContribution } from "@snk/gitlab-user-contribution";
import { getBestRoute } from "@snk/solver/getBestRoute";
import { getPathToPose } from "@snk/solver/getPathToPose";
import type { DrawOptions } from "@snk/svg-creator";
import { getColor, isInside } from "@snk/types/grid";
import type { Grid } from "@snk/types/grid";
import {
  createSnakeFromCells,
  getHeadX,
  getHeadY,
  getSnakeLength,
} from "@snk/types/snake";
import type { Snake } from "@snk/types/snake";
import { snake4 } from "@snk/types/__fixtures__/snake";
import { cellsToGrid } from "./cellsToGrid";

export { basePalettes, palettes } from "./palettes";

export type Source =
  | {
      platform: "github";
      username: string;
      githubToken: string;
      baseUrl?: string;
    }
  | { platform: "gitlab"; username: string; baseUrl?: string }
  | { platform: "forgejo"; username: string; baseUrl: string };

export type Output = {
  format: "svg" | "gif";
  drawOptions: DrawOptions;
  animationOptions: AnimationOptions;
};

export const getUserContribution = async (source: Source) => {
  switch (source.platform) {
    case "github":
      return getGithubUserContribution(source.username, {
        githubToken: source.githubToken,
        baseUrl: source.baseUrl,
      });
    case "gitlab":
      return getGitlabUserContribution(source.username, {
        baseUrl: source.baseUrl,
      });
    case "forgejo":
      return getForgejoUserContribution(source.username, {
        baseUrl: source.baseUrl,
      });
  }
};

/**
 * Rebuild the per-step snake chain so the snake grows by one segment every
 * time its head eats a deep (level >= 3) contribution cell.
 * Routing is untouched: the solver consumes cells in shortest-path order,
 * no level filtering there.
 */
const growSnakeAlongChain = (
  grid: Grid,
  chain: Snake[],
  baseLength: number,
  maxLength: number,
): Snake[] => {
  const heads = chain.map((s) => ({ x: getHeadX(s), y: getHeadY(s) }));
  const eaten = new Set<string>();
  let length = baseLength;

  return heads.map((head, i) => {
    const key = `${head.x},${head.y}`;
    if (
      isInside(grid, head.x, head.y) &&
      getColor(grid, head.x, head.y) >= 3 &&
      !eaten.has(key)
    ) {
      eaten.add(key);
      length = Math.min(length + 1, maxLength);
    }
    const from = Math.max(0, i - length + 1);
    const body = heads.slice(from, i + 1).reverse();
    return createSnakeFromCells(body);
  });
};

export const generateSnakeAnimation = async (
  source: Source,
  outputs: (Output | null)[],
) => {
  console.log(`🎣 fetching user contribution from ${source.platform}`);
  const cells = await getUserContribution(source);
  const grid = cellsToGrid(cells);

  const snake = snake4;
  console.log("📡 computing best route");
  const chain = getBestRoute(grid, snake)!;
  chain.push(...getPathToPose(chain.slice(-1)[0], snake)!);

  const grownChain = growSnakeAlongChain(grid, chain, getSnakeLength(snake), 16);
  const finalLength = getSnakeLength(grownChain[grownChain.length - 1]);
  console.log(`🐍 snake grows from ${getSnakeLength(snake)} to ${finalLength}`);

  return Promise.all(
    outputs.map(async (out, i) => {
      if (!out) return;
      const { format, drawOptions, animationOptions } = out;
      switch (format) {
        case "svg": {
          console.log(`🖌 creating svg (outputs[${i}])`);
          const { createSvg } = await import("@snk/svg-creator");
          return createSvg(grid, cells, grownChain, drawOptions, animationOptions);
        }
        case "gif": {
          console.log(`📹 creating gif (outputs[${i}])`);
          const { createGif } = await import("@snk/gif-creator");
          return createGif(grid, cells, grownChain, drawOptions, animationOptions);
        }
      }
    }),
  );
};

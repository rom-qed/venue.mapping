import "server-only";
import { randomInt } from "node:crypto";

// Short, unambiguous, easy to read aloud or type from a phone.
const WORDS = `amber anchor apple arrow aspen autumn badge bamboo basil beacon birch bison blossom border breeze bridge bronze brook
cabin cactus camel canal candle canyon cedar cherry cinder citrus clover cobalt comet copper coral cosmos cotton crane crystal
daisy delta desert dolphin dune eagle ember falcon fennel fern fig finch fjord flint forest fossil fox galaxy garden garnet
ginger glacier granite grape harbor hazel heron hill honey horizon iris island ivory jade jasmine juniper kestrel kiwi lagoon
lantern lark laurel lemon lily linen lotus lunar magnet mango maple marble meadow melon mint mirror monsoon moss nectar nova
oak ocean olive opal orbit orchid otter palm panda pearl pebble pepper pine planet plum polar poppy prairie quartz quill rain
raven reef ribbon river robin saffron sage salmon sand sapphire satin shell sierra silver sky slate solar sparrow spruce
star stone storm summit sunset swan tango thistle thunder tiger timber topaz tulip tundra valley velvet violet walnut willow
winter yarrow zephyr`.split(/\s+/).filter(Boolean);

/** e.g. "Maple-Harbor-Violet-58": ~27 bits from words + digits, enough behind a slowed-down login. */
export function generatePassword(): string {
  const w = () => { const x = WORDS[randomInt(WORDS.length)]; return x[0].toUpperCase() + x.slice(1); };
  return `${w()}-${w()}-${w()}-${randomInt(10, 100)}`;
}

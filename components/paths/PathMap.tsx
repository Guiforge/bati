import { Image } from "expo-image";
import { View } from "react-native";
import { PATH_BACKDROPS } from "@/constants/pathAssets";
import { PATH_BOX, PATH_PLACES } from "@/constants/pathMap";
import type { PathTree, PathTreeNode } from "@/db/exercises";
import type { AppLanguage } from "@/stores/settings";
import { PathNodeButton } from "./PathNodeButton";
import { PathTrail } from "./PathTrail";
import { pointOf } from "./pathGeometry";

type Props = {
  tree: PathTree;
  /** The painting's width in dp; its height follows the box ratio. */
  width: number;
  lightened: boolean;
  language: AppLanguage;
  onSelect: (node: PathTreeNode) => void;
};

/**
 * One tree on its painting: the way lit under the hero's feet, then a node per movement.
 *
 * The painting and the SVG are decoration for a screen reader, the nodes are the content, listed
 * from the start to the summit. Nothing is locked: a movement ahead is a sketch, still pressable.
 */
export function PathMap({ tree, width, lightened, language, onSelect }: Props) {
  const scale = width / PATH_BOX.width;
  const height = scale * PATH_BOX.height;
  const place = PATH_PLACES[tree.root.enName];

  return (
    <View style={{ width, height }}>
      {place ? (
        <Image
          source={PATH_BACKDROPS[place.key]}
          style={{ position: "absolute", left: 0, top: 0, width, height }}
          contentFit="cover"
          accessible={false}
        />
      ) : null}
      <PathTrail nodes={tree.nodes} trail={place?.trail ?? null} width={width} height={height} />
      {tree.nodes.map((node) => {
        const [x, y] = pointOf(node);
        return (
          <PathNodeButton
            key={node.exercise.id}
            node={node}
            x={x * scale}
            y={y * scale}
            width={width}
            lightened={lightened}
            language={language}
            onPress={() => onSelect(node)}
          />
        );
      })}
    </View>
  );
}

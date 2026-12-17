import { CalculateMetadataFunction, Composition } from "remotion";
import { FightCut, FightProps } from "./FightCut";

const defaultProps: FightProps = {
  fps: 24,
  width: 1280,
  height: 720,
  durationInFrames: 360,
  shots: [],
  sfx: [],
};

// The notebook passes --props=props.json; metadata follows those props.
const calculateMetadata: CalculateMetadataFunction<FightProps> = ({ props }) => ({
  durationInFrames: props.durationInFrames,
  fps: props.fps,
  width: props.width,
  height: props.height,
});

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="FightCut"
      component={FightCut}
      durationInFrames={defaultProps.durationInFrames}
      fps={defaultProps.fps}
      width={defaultProps.width}
      height={defaultProps.height}
      defaultProps={defaultProps}
      calculateMetadata={calculateMetadata}
    />
  );
};

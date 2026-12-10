import { Composition } from "remotion";
import { ReceptaAd } from "./ReceptaAd";
import { DURATION, FPS } from "./timeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Desktop and tablet hero */}
      <Composition id="ReceptaAd" component={ReceptaAd} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
      {/* Phones: a taller 4:5 cut of the same film */}
      <Composition id="ReceptaAdVertical" component={ReceptaAd} durationInFrames={DURATION} fps={FPS} width={1080} height={1350} />
      {/* Text-free backdrop for the website hero */}
      <Composition id="ReceptaBackdrop" component={ReceptaAd} defaultProps={{ backdrop: true }} durationInFrames={DURATION} fps={FPS} width={1280} height={720} />
    </>
  );
};

import Image from "next/image";

type DiaryImageProps = {
  src: string;
};

export function DiaryImage({ src }: DiaryImageProps) {
  return (
    <figure className="received-diary-image">
      <Image
        alt="日記に添付された画像"
        height={600}
        src={src}
        unoptimized
        width={960}
      />
    </figure>
  );
}

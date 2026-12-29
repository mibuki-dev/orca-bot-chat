import {useImageRetry} from './useImageRetry';

type RetryableImageProps = {
  src: string;
  alt: string;
  className?: string;
  loading?: 'eager' | 'lazy';
};

export function RetryableImage({src, alt, className, loading}: RetryableImageProps) {
  const retry = useImageRetry(src);
  return (
    <img
      src={retry.src}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
      onError={retry.onError}
    />
  );
}

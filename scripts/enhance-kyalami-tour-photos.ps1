param(
  [int]$MaxDimension = 2200,
  [int]$Quality = 90,
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$processorSource = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;

public static class KyalamiPhotoEnhancer
{
    private static byte Clamp(double value)
    {
        return (byte)Math.Max(0, Math.Min(255, Math.Round(value)));
    }

    private static int Percentile(int[] histogram, int sampleCount, double percentile)
    {
        int target = (int)Math.Ceiling(sampleCount * percentile);
        int count = 0;
        for (int value = 0; value < histogram.Length; value++)
        {
            count += histogram[value];
            if (count >= target)
                return value;
        }
        return 255;
    }

    private static void NormalizeOrientation(Image image)
    {
        try
        {
            PropertyItem orientation = image.GetPropertyItem(0x0112);
            int value = BitConverter.ToUInt16(orientation.Value, 0);
            RotateFlipType rotation = RotateFlipType.RotateNoneFlipNone;
            switch (value)
            {
                case 2: rotation = RotateFlipType.RotateNoneFlipX; break;
                case 3: rotation = RotateFlipType.Rotate180FlipNone; break;
                case 4: rotation = RotateFlipType.Rotate180FlipX; break;
                case 5: rotation = RotateFlipType.Rotate90FlipX; break;
                case 6: rotation = RotateFlipType.Rotate90FlipNone; break;
                case 7: rotation = RotateFlipType.Rotate270FlipX; break;
                case 8: rotation = RotateFlipType.Rotate270FlipNone; break;
            }
            if (rotation != RotateFlipType.RotateNoneFlipNone)
                image.RotateFlip(rotation);
        }
        catch (ArgumentException) { }
        catch (ExternalException) { }
    }

    public static void Enhance(string inputPath, string outputPath, int maxDimension, int quality)
    {
        using (Image decoded = Image.FromFile(inputPath, true))
        {
            NormalizeOrientation(decoded);
            double scale = Math.Min(1.0, (double)maxDimension / Math.Max(decoded.Width, decoded.Height));
            int width = Math.Max(1, (int)Math.Round(decoded.Width * scale));
            int height = Math.Max(1, (int)Math.Round(decoded.Height * scale));

            using (Bitmap source = new Bitmap(width, height, PixelFormat.Format32bppArgb))
            {
                using (Graphics graphics = Graphics.FromImage(source))
                {
                    graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
                    graphics.CompositingQuality = CompositingQuality.HighQuality;
                    graphics.DrawImage(decoded, new Rectangle(0, 0, width, height));
                }

                Rectangle bounds = new Rectangle(0, 0, width, height);
                BitmapData data = source.LockBits(bounds, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
                byte[] pixels;
                int stride = data.Stride;
                int byteCount = checked(stride * height);
                try
                {
                    if (stride <= 0)
                        throw new InvalidOperationException("Unsupported image row layout.");
                    pixels = new byte[byteCount];
                    Marshal.Copy(data.Scan0, pixels, 0, byteCount);

                    int[] histogram = new int[256];
                    int sampleCount = 0;
                    for (int y = 0; y < height; y++)
                    {
                        int row = y * stride;
                        for (int x = 0; x < width; x++)
                        {
                            int offset = row + x * 4;
                            double luminance =
                                pixels[offset + 2] * 0.2126 +
                                pixels[offset + 1] * 0.7152 +
                                pixels[offset] * 0.0722;
                            histogram[Clamp(luminance)]++;
                            sampleCount++;
                        }
                    }

                    double median = Percentile(histogram, sampleCount, 0.50);
                    double exposure = Math.Max(0.05, Math.Min(0.48, 0.25 + (120.0 - median) / 500.0));
                    double gamma = 1.0 / Math.Pow(2.0, exposure);
                    Parallel.For(0, height, y =>
                    {
                        int row = y * stride;
                        for (int x = 0; x < width; x++)
                        {
                            int offset = row + x * 4;
                            double blue = pixels[offset];
                            double green = pixels[offset + 1];
                            double red = pixels[offset + 2];
                            double luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
                            double tone = Math.Pow(luminance / 255.0, gamma);
                            tone = Math.Max(0.0, Math.Min(1.0, (tone - 0.5) * 1.20 + 0.5));
                            if (tone < 0.32)
                                tone += 0.04 * (1.0 - tone / 0.32);
                            if (tone > 0.78)
                                tone = 0.78 + (tone - 0.78) * 0.58;

                            double targetLuminance = tone * 255.0;
                            double gain = luminance > 0.5 ? targetLuminance / luminance : 0.0;
                            double adjustedRed = red * gain;
                            double adjustedGreen = green * gain;
                            double adjustedBlue = blue * gain;
                            double saturationRange =
                                (Math.Max(red, Math.Max(green, blue)) -
                                 Math.Min(red, Math.Min(green, blue))) / 255.0;
                            double vibrance = 1.24 - 0.18 * saturationRange;

                            pixels[offset] = Clamp(targetLuminance + (adjustedBlue - targetLuminance) * vibrance);
                            pixels[offset + 1] = Clamp(targetLuminance + (adjustedGreen - targetLuminance) * vibrance);
                            pixels[offset + 2] = Clamp(targetLuminance + (adjustedRed - targetLuminance) * vibrance);
                        }
                    });

                    byte[] adjustedPixels = (byte[])pixels.Clone();
                    Parallel.For(1, height - 1, y =>
                    {
                        int row = y * stride;
                        for (int x = 1; x < width - 1; x++)
                        {
                            int center = row + x * 4;
                            for (int channel = 0; channel < 3; channel++)
                            {
                                double value = adjustedPixels[center + channel];
                                double blur = (
                                    value * 4.0 +
                                    adjustedPixels[center - 4 + channel] +
                                    adjustedPixels[center + 4 + channel] +
                                    adjustedPixels[center - stride + channel] +
                                    adjustedPixels[center + stride + channel]) / 8.0;
                                double detail = value - blur;
                                if (Math.Abs(detail) > 2.0)
                                    pixels[center + channel] = Clamp(value + detail * 0.5);
                            }
                        }
                    });
                    Marshal.Copy(pixels, 0, data.Scan0, byteCount);
                }
                finally
                {
                    source.UnlockBits(data);
                }

                ImageCodecInfo jpeg = null;
                foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders())
                    if (codec.MimeType == "image/jpeg") jpeg = codec;
                if (jpeg == null)
                    throw new InvalidOperationException("Windows JPEG encoder is unavailable.");

                string outputDirectory = Path.GetDirectoryName(outputPath);
                if (!Directory.Exists(outputDirectory))
                    Directory.CreateDirectory(outputDirectory);
                using (EncoderParameters parameters = new EncoderParameters(1))
                {
                    parameters.Param[0] = new EncoderParameter(Encoder.Quality, (long)quality);
                    source.Save(outputPath, jpeg, parameters);
                }
            }
        }
    }
}
'@

Add-Type -TypeDefinition $processorSource -ReferencedAssemblies System.Drawing

$repositoryRoot = Split-Path $PSScriptRoot -Parent
$sourceSets = @(
  @{
    Source = Join-Path $repositoryRoot 'src\assets\virtual-tour\kyalami'
    Target = Join-Path $repositoryRoot 'src\assets\virtual-tour\kyalami-enhanced'
  },
  @{
    Source = Join-Path $repositoryRoot 'src\assets\virtual-tour\kyalami-spaces'
    Target = Join-Path $repositoryRoot 'src\assets\virtual-tour\kyalami-spaces-enhanced'
  },
  @{
    Source = Join-Path $repositoryRoot 'src\assets\virtual-tour\kyalami-vacant'
    Target = Join-Path $repositoryRoot 'src\assets\virtual-tour\kyalami-vacant-enhanced'
  },
  @{
    Source = Join-Path $repositoryRoot 'public\kyalami'
    Target = Join-Path $repositoryRoot 'public\kyalami-enhanced'
  }
)

if ($MaxDimension -lt 800) {
  throw 'MaxDimension must be at least 800 pixels.'
}
if ($Quality -lt 70 -or $Quality -gt 100) {
  throw 'Quality must be between 70 and 100.'
}

$filesToProcess = @()
foreach ($set in $sourceSets) {
  if (-not (Test-Path -LiteralPath $set.Source -PathType Container)) {
    throw "Kyalami photo source folder not found: $($set.Source)"
  }
  $filesToProcess += Get-ChildItem -LiteralPath $set.Source -Recurse -File |
    Where-Object { $_.Extension -match '^\.(jpg|jpeg|png)$' } |
    ForEach-Object {
      [pscustomobject]@{
        SourcePath = $_.FullName
        SourceRoot = $set.Source
        TargetRoot = $set.Target
      }
    }
}

if ($filesToProcess.Count -eq 0) {
  throw 'No Kyalami tour photos were found to enhance.'
}

foreach ($targetRoot in ($sourceSets | ForEach-Object { $_.Target })) {
  if ((Test-Path -LiteralPath $targetRoot) -and -not $Force) {
    throw "Enhanced output already exists. Use -Force to regenerate: $targetRoot"
  }
  if (Test-Path -LiteralPath $targetRoot) {
    Remove-Item -LiteralPath $targetRoot -Recurse -Force
  }
  New-Item -ItemType Directory -Path $targetRoot | Out-Null
}

for ($index = 0; $index -lt $filesToProcess.Count; $index++) {
  $file = $filesToProcess[$index]
  $relativePath = $file.SourcePath.Substring($file.SourceRoot.Length).TrimStart('\')
  $relativePath = [IO.Path]::ChangeExtension($relativePath, '.jpg')
  $targetPath = Join-Path $file.TargetRoot $relativePath

  [KyalamiPhotoEnhancer]::Enhance(
    $file.SourcePath,
    $targetPath,
    $MaxDimension,
    $Quality
  )

  if (($index + 1) % 10 -eq 0 -or $index + 1 -eq $filesToProcess.Count) {
    Write-Progress -Activity 'Enhancing Kyalami tour photos' `
      -Status "$($index + 1) / $($filesToProcess.Count)" `
      -PercentComplete ((($index + 1) / $filesToProcess.Count) * 100)
  }
}

Write-Progress -Activity 'Enhancing Kyalami tour photos' -Completed
"Enhanced $($filesToProcess.Count) Kyalami tour photos with local photo processing. Originals were preserved."

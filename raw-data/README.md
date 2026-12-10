# Raw Data

The data in this folder is pulled directly from the NSDUH data and codebooks for the 2024 and 2025 survey years.

The scripts/codebooks.py file was used to generate the *toc.json and *text.txt files, which are the PDF's table of contents and raw text, respectively.
This data was then fed to an LLM, with the request to generate a script that created json files (\*labels.json) with the category codes for each variable (if relevant).
The script that was generated is scripts/nsduh_labels.py.

The 2 raw data files and their respective codebooks are [in this zip file](https://drive.google.com/file/d/1aDA71qAUKlqvSH6RnFaWYD_r8UgxUVd-/view?usp=sharing )

The cleaned CSV files are in the zip file cleaned-csv.zip in this folder.

### JSON files
The JSON files in this folder are files used when generating the final data json files, and hold only the data for the variables to filter on, per response.

### Data Sources
The following
[2024 Data](https://www.samhsa.gov/data/data-we-collect/nsduh-national-survey-drug-use-and-health/datafiles/2024) and [2024 Codebook](https://www.samhsa.gov/data/system/files/media-puf-file/nsduh-2024-ds0001-info-codebook_v1.pdf)

[2025 Data](https://www.samhsa.gov/data/system/files/media-puf-file/NSDUH-2025-DS0001-info-codebook_v1.pdf) and [2024 Codebook](https://www.samhsa.gov/data/system/files/media-puf-file/nsduh-2025-ds0001-info-codebook_v1.pdf#page=484)

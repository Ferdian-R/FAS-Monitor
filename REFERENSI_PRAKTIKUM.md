# Referensi praktikum integrasi machine learning

Sumber: Praktikum Iris · Lab RDBI — Edisi Visual Kelas, 19 halaman, disediakan oleh pengguna.

## Penerapan untuk proyek ini

- Pisahkan pelatihan model dari inferensi: dashboard memakai model yang telah disimpan oleh tim model. Dashboard tidak melatih model.
- Alur sistem: pengguna memilih saham dan memasukkan data → Streamlit menerima data → `deteksi_hari_baru.py` memvalidasi, membentuk fitur, dan memanggil model → dashboard menampilkan hasil atau pesan kesalahan.
- Jaga kontrak masukan, urutan fitur, struktur hasil, dan versi pustaka agar sesuai dengan model yang dilatih. Muat model sekali dan gunakan kembali.
- Uji masukan yang valid dan tidak valid; saat model tersedia, uji pemuatan model dan bandingkan hasilnya dengan uji penerimaan proyek.
- Siapkan penjelasan untuk demo: peran antarmuka, modul pemrosesan/model, data yang masuk, hasil, dan cara menangani kesalahan.

## Perbedaan dengan praktikum Iris

Praktikum memakai React, API Flask, dan Decision Tree untuk klasifikasi bunga. Proyek ini memakai Streamlit yang memanggil modul Python secara langsung, serta Isolation Forest dan LOF untuk mendeteksi hari tidak biasa. Halaman 17 praktikum juga menyebut pemanggilan langsung dari Python dan pemrosesan batch CSV sebagai pilihan integrasi. Karena itu, React, Flask, endpoint HTTP, dan uji HTTP 200/400 tidak otomatis diperlukan untuk implementasi saat ini. Jika dosen mewajibkan arsitektur atau bukti HTTP seperti contoh Iris, kebutuhan tersebut harus disesuaikan dengan tim dan spesifikasi tugas.

Model, data historis, dan hasil uji penerimaan masih menunggu penyerahan dari tim model. Referensi praktikum tidak mengubah kontrak model atau menggantikan kebutuhan uji model sebenarnya.

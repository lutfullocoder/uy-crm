Bu papkadagi `*.caddy` fayllar serverga xos (gitga tushmaydi). Namuna (`main.caddy`):

```
api.savdoapp.uz {
	encode zstd gzip
	reverse_proxy main-web:80
}
```

`deploy/new-company.sh` o'z kompaniyasi uchun `<nom>.caddy` ni o'zi yozadi.

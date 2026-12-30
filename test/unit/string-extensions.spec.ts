import { ImageTransform } from '../../src/assets';
import '../../src/common/string-extensions';

describe('String Extension', () => {
  it('should return correct string value', () => {
    const url = 'www.example.com';
    const transformObj = new ImageTransform().resize({ width: 300 }).crop({ width: 100, height: 200 });
    const transformedURL = url + '?width=300&crop=100,200';
    expect(url.transform(transformObj)).toBe(transformedURL);
  });

  it('should add to the query string that the URL already has', () => {
    const url = 'https://images.contentstack.io/a.png?version=1';
    expect(url.transform(new ImageTransform().resize({ width: 300 }))).toBe(`${url}&width=300`);
  });

  it('should return the URL as it is without transformations', () => {
    expect('www.example.com'.transform(new ImageTransform())).toBe('www.example.com');
  });
});
